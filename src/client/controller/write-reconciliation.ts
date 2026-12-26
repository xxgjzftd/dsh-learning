import {
  createEmptyLearningData,
  type LearningSnapshot,
  type Mutation,
  type MutationResult,
} from '../../shared/pure';
import { sameAnchor } from './helpers';

/**
 * 确认写入时，根据提交前后的快照判断变更是否已经生效。
 *
 * 纯函数，不修改输入、不读取控制器状态。结果未知时由 `confirmWrite` 调用，只有能够
 * 从快照差异确认本次 mutation 已应用时才按成功收尾，无法确认则回到可重试失败。
 */
export function reconcileMutation(
  baseline: LearningSnapshot | null,
  after: LearningSnapshot,
  mutation: Mutation,
): { applied: boolean; result: MutationResult } {
  const before = baseline?.data ?? createEmptyLearningData();
  const data = after.data;
  const beforeNodeIds = new Set(before.nodes.map((node) => node.id));
  const beforeTreeIds = new Set(before.trees.map((tree) => tree.id));
  const beforeQuestionIds = new Set(before.reviewQuestions.map((question) => question.id));
  const beforeReviewRecordIds = new Set(before.reviewRecords.map((record) => record.id));
  const beforeBlindIds = new Set(before.blindTests.map((record) => record.id));
  const beforeTopicIds = new Set(before.topics.map((topic) => topic.id));

  switch (mutation.type) {
    case 'create-root': {
      for (const tree of data.trees) {
        if (beforeTreeIds.has(tree.id)) {
          continue;
        }
        const root = data.nodes.find((node) => node.id === tree.rootNodeId);
        if (root !== undefined && root.question.trim() === mutation.question.trim()) {
          return {
            applied: true,
            result: {
              treeId: tree.id,
              nodeId: root.id,
              answerVersionId: root.activeAnswerVersionId,
            },
          };
        }
      }
      break;
    }
    case 'create-follow-up': {
      for (const node of data.nodes) {
        if (beforeNodeIds.has(node.id)) {
          continue;
        }
        if (
          node.parentId === mutation.parentNodeId &&
          node.question.trim() === mutation.question.trim() &&
          node.anchor !== null &&
          sameAnchor(node.anchor, mutation.anchor)
        ) {
          return {
            applied: true,
            result: {
              treeId: node.treeId,
              nodeId: node.id,
              answerVersionId: node.activeAnswerVersionId,
            },
          };
        }
      }
      break;
    }
    case 'append-answer': {
      const node = data.nodes.find((item) => item.id === mutation.nodeId);
      const beforeNode = before.nodes.find((item) => item.id === mutation.nodeId);
      if (node !== undefined) {
        const beforeAnswerIds = new Set(beforeNode?.answers.map((answer) => answer.id) ?? []);
        const added = node.answers.find(
          (answer) =>
            !beforeAnswerIds.has(answer.id) &&
            answer.kind === 'reexplanation' &&
            answer.markdown === mutation.answer.markdown,
        );
        if (added !== undefined) {
          return {
            applied: true,
            result: {
              treeId: node.treeId,
              nodeId: node.id,
              answerVersionId: added.id,
            },
          };
        }
      }
      break;
    }
    case 'set-understanding': {
      const node = data.nodes.find((item) => item.id === mutation.nodeId);
      if (node !== undefined && node.understanding === mutation.understanding) {
        return {
          applied: true,
          result: { treeId: node.treeId, nodeId: node.id },
        };
      }
      break;
    }
    case 'append-summary': {
      const source = data.nodes.find((node) => node.id === mutation.nodeId);
      const parent =
        source?.parentId === null || source?.parentId === undefined
          ? undefined
          : data.nodes.find((node) => node.id === source.parentId);
      const beforeParent =
        parent === undefined
          ? undefined
          : before.nodes.find((node) => node.id === parent.id);
      if (parent !== undefined) {
        const beforeIds = new Set(beforeParent?.supplements.map((item) => item.id) ?? []);
        const added = parent.supplements.find(
          (item) =>
            !beforeIds.has(item.id) &&
            item.sourceNodeId === mutation.nodeId &&
            item.sourceAnswerVersionId === mutation.baseAnswerVersionId &&
            item.text.trim() === mutation.text.trim(),
        );
        if (added !== undefined) {
          return {
            applied: true,
            result: {
              treeId: parent.treeId,
              nodeId: parent.id,
              supplementId: added.id,
            },
          };
        }
      }
      break;
    }
    case 'save-retell': {
      const node = data.nodes.find((item) => item.id === mutation.nodeId);
      const retell = node?.retell ?? null;
      if (
        node !== undefined &&
        retell !== null &&
        retell.answerVersionId === mutation.answerVersionId &&
        retell.explanation.trim() === mutation.explanation.trim()
      ) {
        return {
          applied: true,
          result: { treeId: node.treeId, nodeId: node.id, retellId: retell.id },
        };
      }
      break;
    }
    case 'save-diagram': {
      const node = data.nodes.find((item) => item.id === mutation.nodeId);
      const answer = node?.answers.find((item) => item.id === mutation.answerVersionId);
      const beforeNode = before.nodes.find((item) => item.id === mutation.nodeId);
      const beforeAnswer = beforeNode?.answers.find(
        (item) => item.id === mutation.answerVersionId,
      );
      const beforeIds = new Set(beforeAnswer?.diagrams.map((item) => item.id) ?? []);
      const added = answer?.diagrams.find((item) => !beforeIds.has(item.id));
      if (node !== undefined && added !== undefined) {
        return {
          applied: true,
          result: {
            treeId: node.treeId,
            nodeId: node.id,
            answerVersionId: mutation.answerVersionId,
            diagramId: added.id,
          },
        };
      }
      break;
    }
    case 'create-review-question': {
      const added = data.reviewQuestions.find(
        (question) =>
          !beforeQuestionIds.has(question.id) &&
          question.sourceNodeId === mutation.nodeId &&
          question.sourceAnswerVersionId === mutation.answerVersionId &&
          question.question.trim() === mutation.question.trim() &&
          question.referenceAnswer.trim() === mutation.referenceAnswer.trim(),
      );
      if (added !== undefined) {
        const node = data.nodes.find((item) => item.id === mutation.nodeId);
        return {
          applied: true,
          result: {
            treeId: node?.treeId,
            nodeId: mutation.nodeId,
            answerVersionId: mutation.answerVersionId,
            reviewQuestionId: added.id,
            dueOn: added.dueOn,
          },
        };
      }
      break;
    }
    case 'rate-review': {
      const added = data.reviewRecords.find(
        (record) =>
          !beforeReviewRecordIds.has(record.id) &&
          record.reviewQuestionId === mutation.questionId &&
          record.rating === mutation.rating,
      );
      if (added !== undefined) {
        const question = data.reviewQuestions.find((item) => item.id === mutation.questionId);
        const source = data.nodes.find((node) => node.id === question?.sourceNodeId);
        return {
          applied: true,
          result: {
            treeId: source?.treeId,
            nodeId: source?.id,
            reviewQuestionId: mutation.questionId,
            reviewRecordId: added.id,
            dueOn: added.dueOn,
          },
        };
      }
      break;
    }
    case 'save-blind-test': {
      const added = data.blindTests.find(
        (record) =>
          !beforeBlindIds.has(record.id) &&
          record.items.length === mutation.items.length &&
          record.items.every(
            (item, index) =>
              item.questionId === mutation.items[index]?.questionId &&
              item.correct === mutation.items[index]?.correct,
          ),
      );
      if (added !== undefined) {
        return { applied: true, result: { blindTestId: added.id } };
      }
      break;
    }
    case 'create-topic': {
      const added = data.topics.find(
        (topic) =>
          !beforeTopicIds.has(topic.id) && topic.name.trim() === mutation.name.trim(),
      );
      if (added !== undefined) {
        return { applied: true, result: { topicId: added.id } };
      }
      break;
    }
    case 'rename-topic': {
      const topic = data.topics.find((item) => item.id === mutation.topicId);
      if (topic !== undefined && topic.name.trim() === mutation.name.trim()) {
        return { applied: true, result: { topicId: topic.id } };
      }
      break;
    }
    case 'delete-topic': {
      const existed = beforeTopicIds.has(mutation.topicId);
      const stillExists = data.topics.some((topic) => topic.id === mutation.topicId);
      if (existed && !stillExists) {
        return { applied: true, result: { topicId: mutation.topicId } };
      }
      break;
    }
    case 'delete-tree': {
      const existed = beforeTreeIds.has(mutation.treeId);
      const stillExists = data.trees.some((tree) => tree.id === mutation.treeId);
      if (existed && !stillExists) {
        return { applied: true, result: { treeId: mutation.treeId } };
      }
      break;
    }
    case 'assign-tree-topic': {
      const tree = data.trees.find((item) => item.id === mutation.treeId);
      if (tree !== undefined && tree.topicId === mutation.topicId) {
        return { applied: true, result: { treeId: tree.id, topicId: tree.topicId } };
      }
      break;
    }
  }
  return { applied: false, result: {} };
}
