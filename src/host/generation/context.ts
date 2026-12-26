import { LearningDomainError } from '../../shared/errors';
import { matchAnchorQuote, matchFocusQuote } from '../../shared/grammar';
import { answerPlainText } from '../../shared/markdown';
import type { GenerateRequest } from '../../shared/protocol';
import type {
  Anchor,
  AnswerVersion,
  LearningData,
  LearningNode,
} from '../../shared/types';

/**
 * 生成任务的最小上下文组装。
 *
 * 每个任务只读取当前问题与必要的来源、回答或用户输入，不读取其他分支、其他学习脉络、
 * 复习记录、盲测、分类或视图状态。任务前提在组装前校验，失败返回共享领域错误。
 */

/** 图示业务校验所需的上下文。 */
interface ResolvedDiagramContext {
  readonly question: string;
  readonly answerMarkdown: string;
  readonly focusQuote?: string;
}

/** 已解析的生成任务上下文。 */
interface ResolvedGenerationContext {
  readonly task: GenerateRequest['task'];
  /** 发送给模型的当前任务上下文文本，不含任务指令与输出契约。 */
  readonly promptContext: string;
  /** 仅 `diagram` 任务携带，用于图示引文与数值来源校验。 */
  readonly diagram?: ResolvedDiagramContext;
}

function section(title: string, body: string): string {
  return `### ${title}\n${body.trim()}\n`;
}

function compose(sections: readonly string[]): string {
  return sections.join('\n').trim();
}

function requireNode(data: LearningData, nodeId: string): LearningNode {
  const node = data.nodes.find((candidate) => candidate.id === nodeId);
  if (node === undefined) {
    throw new LearningDomainError('NOT_FOUND', '未找到对应的节点。', { nodeId });
  }
  return node;
}

function requireActiveAnswer(
  node: LearningNode,
  answerVersionId: string,
  staleMessage: string,
): AnswerVersion {
  const active = node.answers.find((answer) => answer.id === node.activeAnswerVersionId);
  if (active === undefined) {
    throw new LearningDomainError('PRECONDITION_FAILED', '节点的活动回答版本不存在，请刷新后重试。');
  }
  const requested = node.answers.find((answer) => answer.id === answerVersionId);
  if (requested === undefined) {
    throw new LearningDomainError('NOT_FOUND', '未找到对应的回答版本。', {
      nodeId: node.id,
      answerVersionId,
    });
  }
  if (node.activeAnswerVersionId !== answerVersionId) {
    throw new LearningDomainError('PRECONDITION_FAILED', staleMessage);
  }
  return active;
}

interface NodeSource {
  readonly parent: LearningNode;
  readonly anchor: Anchor;
}

function nodeSource(data: LearningData, node: LearningNode): NodeSource | undefined {
  if (node.parentId === null) {
    return undefined;
  }
  const parent = requireNode(data, node.parentId);
  if (node.anchor === null) {
    throw new LearningDomainError('PRECONDITION_FAILED', '节点缺少来源锚点，请刷新后重试。');
  }
  return { parent, anchor: node.anchor };
}

function formatNodeSource(source: NodeSource | undefined): string {
  if (source === undefined) {
    return '（根节点，无来源）';
  }
  if (source.anchor.origin === 'direct') {
    return `- 父节点问题：${source.parent.question}\n- 来源：直接追问自父节点的回答`;
  }
  return `- 父节点问题：${source.parent.question}\n- 锚点：${source.anchor.quote}`;
}

function assertAnchorInAnswer(active: AnswerVersion, anchor: Anchor): void {
  if (anchor.origin === 'direct') {
    return;
  }
  const mismatch = matchAnchorQuote(anchor, active);
  if (mismatch === 'empty') {
    throw new LearningDomainError('BAD_REQUEST', '锚点引文不能为空。');
  }
  if (mismatch === 'selection') {
    throw new LearningDomainError(
      'PRECONDITION_FAILED',
      '锚点引文不在父节点当前活动回答的可见文本中，请重新选择后追问。',
    );
  }
  if (mismatch === 'concept') {
    throw new LearningDomainError(
      'PRECONDITION_FAILED',
      '概念锚点必须引用父节点当前活动回答的一个概念。',
    );
  }
}

function questionChain(data: LearningData, parent: LearningNode): string[] {
  const questions: string[] = [];
  const seen = new Set<string>();
  let current: LearningNode | undefined = parent;
  while (current !== undefined) {
    if (seen.has(current.id)) {
      throw new LearningDomainError('PRECONDITION_FAILED', '学习脉络的问题链无效，请刷新后重试。');
    }
    seen.add(current.id);
    questions.push(current.question);
    current = current.parentId === null ? undefined : requireNode(data, current.parentId);
  }
  return questions.reverse();
}

/**
 * 按任务组装最小上下文并校验任务前提。
 *
 * @param data 当前已提交学习数据。
 * @param request 已通过结构校验的生成请求。
 * @returns 模型任务上下文与图示校验所需字段。
 * @throws `NOT_FOUND` 目标节点或回答版本不存在。`PRECONDITION_FAILED` 目标回答不是活动回答、
 *   摘要来源节点不满足非根且已理解、锚点或焦点不再成立。
 */
export function resolveGenerationContext(
  data: LearningData,
  request: GenerateRequest,
): ResolvedGenerationContext {
  switch (request.task) {
    case 'answer-initial': {
      return {
        task: request.task,
        promptContext: compose([
          section('当前问题', request.input.question.trim()),
        ]),
      };
    }
    case 'answer-followup': {
      const parent = requireNode(data, request.input.parentNodeId);
      const anchor = request.input.anchor;
      const active = requireActiveAnswer(
        parent,
        anchor.answerVersionId,
        '锚点必须引用父节点当前的活动回答，请刷新后重试。',
      );
      assertAnchorInAnswer(active, anchor);
      const chain = questionChain(data, parent)
        .map((question, index) => `${index + 1}. ${question}`)
        .join('\n');
      return {
        task: request.task,
        promptContext: compose([
          section('问题链（根问题至父节点）', chain),
          section(
            anchor.origin === 'direct' ? '父回答版本' : '锚点所在父回答版本',
            active.markdown,
          ),
          ...(anchor.origin === 'direct'
            ? []
            : [section('锚点', anchor.quote)]),
          section('当前追问', request.input.question.trim()),
        ]),
      };
    }
    case 'answer-reexplain': {
      const node = requireNode(data, request.input.nodeId);
      const active = requireActiveAnswer(
        node,
        request.input.baseAnswerVersionId,
        '基准回答已不是活动回答，请刷新后重试。',
      );
      return {
        task: request.task,
        promptContext: compose([
          section('当前问题', node.question),
          section('节点来源', formatNodeSource(nodeSource(data, node))),
          section('活动回答', active.markdown),
        ]),
      };
    }
    case 'diagram': {
      const node = requireNode(data, request.input.nodeId);
      const active = requireActiveAnswer(
        node,
        request.input.answerVersionId,
        '目标回答已不是活动回答，请刷新后重试。',
      );
      const focus = request.input.focus ?? null;
      if (focus !== null) {
        if (matchFocusQuote(focus.quote, answerPlainText(active.markdown)) !== 'ok') {
          throw new LearningDomainError(
            'PRECONDITION_FAILED',
            '图示焦点引文不在目标回答的可见文本中，请重新选择后重试。',
          );
        }
      }
      return {
        task: request.task,
        promptContext: compose([
          section('当前问题', node.question),
          section('目标回答', active.markdown),
          ...focus === null ? [] : [section('图示焦点（所选句）', focus.quote)],
        ]),
        diagram: {
          question: node.question,
          answerMarkdown: active.markdown,
          ...focus === null ? {} : { focusQuote: focus.quote },
        },
      };
    }
    case 'retell-evaluate': {
      const node = requireNode(data, request.input.nodeId);
      const active = requireActiveAnswer(
        node,
        request.input.answerVersionId,
        '目标回答已不是活动回答，请刷新后重试。',
      );
      return {
        task: request.task,
        promptContext: compose([
          section('当前问题', node.question),
          section('节点来源', formatNodeSource(nodeSource(data, node))),
          section('目标回答', active.markdown),
          section('用户讲解', request.input.explanation),
        ]),
      };
    }
    case 'summary-draft': {
      const node = requireNode(data, request.input.nodeId);
      if (node.parentId === null) {
        throw new LearningDomainError('PRECONDITION_FAILED', '只有非根节点可以生成摘要。');
      }
      if (node.understanding !== 'understood') {
        throw new LearningDomainError(
          'PRECONDITION_FAILED',
          '只有已理解的节点可以生成摘要，请刷新后重试。',
        );
      }
      const active = requireActiveAnswer(
        node,
        request.input.baseAnswerVersionId,
        '基准回答已不是活动回答，请刷新后重试。',
      );
      const source = nodeSource(data, node);
      if (source === undefined) {
        throw new LearningDomainError('PRECONDITION_FAILED', '只有非根节点可以生成摘要。');
      }
      return {
        task: request.task,
        promptContext: compose([
          section('父节点问题', source.parent.question),
          ...(source.anchor.origin === 'direct'
            ? []
            : [section('锚点', source.anchor.quote)]),
          section('当前问题', node.question),
          section('活动回答', active.markdown),
        ]),
      };
    }
    case 'review-draft': {
      const node = requireNode(data, request.input.nodeId);
      const active = requireActiveAnswer(
        node,
        request.input.sourceAnswerVersionId,
        '来源回答已不是活动回答，请刷新后重试。',
      );
      return {
        task: request.task,
        promptContext: compose([
          section('当前问题', node.question),
          section('节点来源', formatNodeSource(nodeSource(data, node))),
          section('目标回答', active.markdown),
        ]),
      };
    }
  }
}
