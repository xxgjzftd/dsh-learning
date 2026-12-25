import { describe, expect, it } from 'vitest'
import { createRichData } from '../unit/support/fixtures'
import {
  answer,
  dataOf,
  makeNode,
  makeTopic,
  makeTree,
  SHANGHAI,
} from './support/data'
import { buildArchiveBytes } from './support/archive'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  actAndWait,
  chooseImportFile,
  click,
  clickTestId,
  fireEvent,
  openPage,
  screen,
  typeInto,
  waitUntil,
  within,
} from './support/harness'

installConsoleGuard()

/**
 * 真实样例数据（与 sample.zip 同源）在数据版本 11 上的新 IA 回归。
 *
 * 样例含 1 个分类、2 条学习脉络、5 个节点、4 道复习问题（3 道到期）、3 个未解问题、
 * 2 条盲测记录（最近一次正确 1 / 3，错题 rq-1 与 rq-4）。
 */
const SAMPLE_REVISION = 11
const SAMPLE_NOW = '2026-01-10T04:00:00.000Z'

async function openSamplePage() {
  const host = await createSystemHost({
    initial: createRichData(),
    revision: SAMPLE_REVISION,
    now: SAMPLE_NOW,
  })
  const page = await openPage(host, { timeZone: SHANGHAI })
  return { host, page }
}

function visibleThreadIds(): string[] {
  return Array.from(
    screen.getByTestId('tree-list').querySelectorAll<HTMLElement>('[data-testid^="tree-item-"]'),
  ).map((item) => item.getAttribute('data-testid')?.replace('tree-item-', '') ?? '')
}

const LEGACY_TERMS = ['追问树', '主题', '未归类', '复习中心', '复习队列'] as const

/** 新 IA 任一页面都不应以可见文本、aria-label、title 或 placeholder 显示旧称。 */
function expectNoLegacyTerms(): void {
  const root = screen.getByTestId('learning-page')
  const visible = root.cloneNode(true) as HTMLElement
  visible.querySelectorAll('style, script').forEach((element) => element.remove())
  const text = visible.textContent ?? ''
  const attributes = Array.from(root.querySelectorAll<HTMLElement>('[aria-label], [title], [placeholder]'))
    .map((element) =>
      [
        element.getAttribute('aria-label') ?? '',
        element.getAttribute('title') ?? '',
        element.getAttribute('placeholder') ?? '',
      ].join(' '),
    )
    .join('\n')
  for (const term of LEGACY_TERMS) {
    expect(text, '页面可见文本').not.toContain(term)
    expect(attributes, '页面 aria 文本').not.toContain(term)
  }
}

describe('补充回归：新 IA 纯入口目录与八入口导航', () => {
  it('学习目录只保留三组八个入口，不含计数、树列表、筛选、表单或根问题输入', async () => {
    const { host } = await openSamplePage()

    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expect(screen.getByTestId('nav-toggle').getAttribute('aria-expanded')).toBe('false')
    // 关闭时仍保留 learning-nav 与入口 DOM。
    expect(screen.getByTestId('learning-nav')).toBeTruthy()
    await clickTestId('nav-toggle')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(false)

    const nav = screen.getByRole('navigation', { name: '学习目录' })
    expect(nav.getAttribute('data-testid')).toBe('learning-nav')
    expect(nav.querySelectorAll('section')).toHaveLength(3)
    expect(within(nav).getAllByRole('list')).toHaveLength(3)
    expect(within(nav).getAllByRole('listitem')).toHaveLength(8)
    expect(within(nav).getAllByRole('button')).toHaveLength(8)
    expect(
      within(nav)
        .getAllByRole('button')
        .map((entry) => entry.getAttribute('data-testid')),
    ).toEqual([
      'nav-overview',
      'nav-threads',
      'nav-unresolved',
      'nav-due',
      'nav-blind-start',
      'nav-blind-result',
      'nav-topics',
      'nav-data',
    ])
    for (const [testId, label] of [
      ['nav-overview', '学习总览'],
      ['nav-threads', '学习脉络'],
      ['nav-unresolved', '未解问题'],
      ['nav-due', '复习'],
      ['nav-blind-start', '盲测'],
      ['nav-blind-result', '盲测记录'],
      ['nav-topics', '分类'],
      ['nav-data', '数据'],
    ] as const) {
      expect(within(nav).getByTestId(testId).textContent).toContain(label)
    }
    expect(within(nav).getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
      '学习',
      '复习与检测',
      '管理',
    ])
    expect(within(nav).getByTestId('nav-overview').getAttribute('aria-current')).toBe('page')

    // 纯入口：无计数数字、无列表、无分类筛选、无表单/select/根问题输入/导入导出。
    expect(nav.textContent ?? '').not.toMatch(/\d/)
    expect(nav.querySelector('input, textarea, select, form, fieldset')).toBeNull()
    expect(nav.querySelector('[data-testid^="tree-"]')).toBeNull()
    expect(nav.querySelector('[data-testid^="topic-"]')).toBeNull()
    expect(nav.querySelector('[data-testid*="count"]')).toBeNull()
    expect(nav.querySelector('[data-testid$="-details"]')).toBeNull()
    expect(within(nav).queryByTestId('tree-list')).toBeNull()
    expect(within(nav).queryByTestId('home-tree-list')).toBeNull()
    expect(within(nav).queryByTestId('root-question-input')).toBeNull()
    expect(within(nav).queryByTestId('export-button')).toBeNull()
    expect(within(nav).queryByTestId('import-input')).toBeNull()
    expect(within(nav).queryByTestId('topic-name-input')).toBeNull()

    await host.close()
  })

  it('八个入口分别到达对应页面，学习脉络与节点都把学习脉络标为当前页', async () => {
    const { host } = await openSamplePage()

    const expectCurrent = (testId: string): void => {
      for (const other of [
        'nav-overview',
        'nav-threads',
        'nav-unresolved',
        'nav-due',
        'nav-blind-start',
        'nav-blind-result',
        'nav-topics',
        'nav-data',
      ]) {
        expect(screen.getByTestId(other).getAttribute('aria-current')).toBe(
          other === testId ? 'page' : null,
        )
      }
    }

    // 学习脉络 → 节点：两者均将目录的「学习脉络」标为当前页。
    await clickTestId('nav-toggle')
    await clickTestId('nav-threads')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('threads')
    expect(screen.getByTestId('threads-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '学习脉络' })).toBeTruthy()
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expectCurrent('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('node-view')).toBeTruthy()
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      'TCP 如何保证可靠传输？',
    )
    expectCurrent('nav-threads')
    await clickTestId('node-back-to-threads')
    expect(screen.getByTestId('threads-view')).toBeTruthy()

    // 未解问题。
    await clickTestId('nav-toggle')
    await clickTestId('nav-unresolved')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('unresolved')
    expect(screen.getByTestId('unresolved-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: /未解问题/ })).toBeTruthy()
    expect(screen.getByTestId('unresolved-list')).toBeTruthy()
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expectCurrent('nav-unresolved')

    // 复习。
    await clickTestId('nav-toggle')
    await clickTestId('nav-due')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('review-center')
    expect(screen.getByTestId('review-center-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '复习' })).toBeTruthy()
    expect(screen.getByTestId('review-tab-due').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expectCurrent('nav-due')

    // 盲测记录。
    await clickTestId('nav-toggle')
    await clickTestId('nav-blind-result')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('blind-result')
    expect(screen.getByTestId('blind-result-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '盲测记录' })).toBeTruthy()
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('1')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expectCurrent('nav-blind-result')

    // 分类。
    await clickTestId('nav-toggle')
    await clickTestId('nav-topics')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('topics')
    expect(screen.getByTestId('topics-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '分类' })).toBeTruthy()
    expect(screen.getByTestId('topic-name-input')).toBeTruthy()
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expectCurrent('nav-topics')

    // 数据。
    await clickTestId('nav-toggle')
    await clickTestId('nav-data')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('data')
    expect(screen.getByTestId('data-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '数据' })).toBeTruthy()
    expect(screen.getByTestId('export-button')).toBeTruthy()
    expect(screen.getByTestId('import-input')).toBeTruthy()
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expectCurrent('nav-data')

    // 学习总览。
    await clickTestId('nav-toggle')
    await clickTestId('nav-overview')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    expect(screen.getByTestId('overview-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '学习总览' })).toBeTruthy()
    expect(screen.getByTestId('root-question-input')).toBeTruthy()
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expectCurrent('nav-overview')

    // 盲测：专注选题页隐藏目录；选题页的「盲测记录」链接可达记录页，再返回选题与总览。
    await clickTestId('nav-toggle')
    await clickTestId('nav-blind-start')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('blind-select')
    expect(screen.getByTestId('learning-page').dataset.focused).toBe('true')
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '选择盲测复习问题' })).toBeTruthy()
    expect(screen.queryByTestId('learning-nav')).toBeNull()
    expect(screen.queryByTestId('nav-toggle')).toBeNull()
    await clickTestId('blind-select-records')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('blind-result')
    expect(screen.getByTestId('blind-result-view')).toBeTruthy()
    expectCurrent('nav-blind-result')
    await clickTestId('blind-again')
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    await clickTestId('blind-back')
    expect(screen.getByTestId('overview-view')).toBeTruthy()
    expectCurrent('nav-overview')

    await host.close()
  })

  it('学习脉络页支持分类筛选、分类菜单与“管理分类”入口，不使用原生 select', async () => {
    const { host, page } = await openSamplePage()
    await clickTestId('nav-threads')

    expect(screen.getByTestId('threads-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '学习脉络' })).toBeTruthy()
    expect(screen.getByTestId('threads-count').textContent).toBe('2 条')
    expect(screen.getByTestId('threads-count').className).not.toContain(
      'dsh-learning-visually-hidden',
    )
    expect(screen.getByTestId('threads-manage-topics').textContent).toBe('管理分类')
    expect(screen.getByTestId('threads-view').querySelector('select')).toBeNull()
    expect(screen.getByTestId('topic-filter').getAttribute('role')).toBe('group')
    expect(screen.getByTestId('topic-filter-all').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('topic-filter-uncategorized').textContent).toBe('未分类')
    expect(screen.getByTestId('topic-filter-topic-1').textContent).toBe('网络基础')
    expect(screen.getByTestId('topic-filter-topic-1').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByTestId('tree-list-count').textContent).toBe('显示 2 / 2 条')
    // 标题只保留一个可见计数；筛选明细留在 DOM 中供读屏与回归读取。
    expect(screen.getByTestId('tree-list-count').className).toContain(
      'dsh-learning-visually-hidden',
    )
    expect(visibleThreadIds()).toEqual(['tree-1', 'tree-2'])

    // 分类筛选：未分类只显示 tree-2，指定分类只显示 tree-1，全部恢复两条。
    await clickTestId('topic-filter-uncategorized')
    expect(screen.getByTestId('topic-filter-uncategorized').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('topic-filter-all').getAttribute('aria-pressed')).toBe('false')
    expect(visibleThreadIds()).toEqual(['tree-2'])
    expect(screen.getByTestId('tree-list-count').textContent).toBe('显示 1 / 2 条')
    await clickTestId('topic-filter-topic-1')
    expect(visibleThreadIds()).toEqual(['tree-1'])
    await clickTestId('topic-filter-all')
    expect(visibleThreadIds()).toEqual(['tree-1', 'tree-2'])

    // 分类菜单：焦点在选项上时按 Escape 只关闭菜单，并把焦点还给触发按钮。
    await clickTestId('tree-topic-button-tree-1')
    expect(screen.getByTestId('tree-topic-menu-tree-1')).toBeTruthy()
    const escapeOption = screen.getByTestId('tree-topic-option-tree-1-topic-1')
    escapeOption.focus()
    expect(document.activeElement).toBe(escapeOption)
    await actAndWait(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(screen.queryByTestId('tree-topic-menu-tree-1')).toBeNull()
    expect(screen.getByTestId('learning-page').dataset.view).toBe('threads')
    expect(screen.getByTestId('threads-view')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByTestId('tree-topic-button-tree-1'))

    // 分类菜单：把未分类的 tree-2 归入「网络基础」。
    await clickTestId('tree-topic-button-tree-2')
    const menu = screen.getByTestId('tree-topic-menu-tree-2')
    expect(within(menu).getByTestId('tree-topic-option-tree-2-uncategorized').getAttribute('aria-pressed')).toBe(
      'true',
    )
    expect(within(menu).getByTestId('tree-topic-option-tree-2-topic-1').getAttribute('aria-pressed')).toBe(
      'false',
    )
    const putGate = host.storage.holdNextPut()
    const assignmentOption = screen.getByTestId('tree-topic-option-tree-2-topic-1')
    assignmentOption.focus()
    await clickTestId('tree-topic-option-tree-2-topic-1')
    await putGate.entered
    await actAndWait(async () => {
      await Promise.resolve()
    })
    const pendingTrigger = screen.getByTestId('tree-topic-button-tree-2') as HTMLButtonElement
    expect(pendingTrigger.disabled).toBe(true)
    // 保存期间按钮禁用，浏览器会把焦点移到 body；不能在此时错误地声称已回焦。
    expect(document.activeElement).not.toBe(pendingTrigger)
    putGate.release()
    await waitUntil(() => {
      expect(
        page.state().snapshot?.data.trees.find((tree) => tree.id === 'tree-2')?.topicId,
      ).toBe('topic-1')
    })
    await waitUntil(() => {
      expect(document.activeElement).toBe(screen.getByTestId('tree-topic-button-tree-2'))
    })
    expect(screen.queryByTestId('tree-topic-menu-tree-2')).toBeNull()
    expect(screen.getByTestId('feedback-message').textContent).toBe('已更新分类。')
    expect(screen.getByTestId('tree-topic-button-tree-2').textContent).toContain('网络基础')
    expect(visibleThreadIds()).toEqual(['tree-1', 'tree-2'])

    // 筛选后无结果：显示空态与清空按钮，点击清空已选分类后恢复全部。
    await clickTestId('topic-filter-uncategorized')
    expect(screen.getByTestId('threads-filter-empty')).toBeTruthy()
    expect(screen.getByTestId('tree-list-empty').textContent).toContain('当前分类下没有学习脉络。')
    expect(screen.queryByTestId('tree-list')).toBeNull()
    expect(screen.getByTestId('tree-list-count').textContent).toBe('显示 0 / 2 条')
    await clickTestId('threads-clear-filter')
    expect(screen.getByTestId('topic-filter-all').getAttribute('aria-pressed')).toBe('true')
    expect(visibleThreadIds()).toEqual(['tree-1', 'tree-2'])
    await clickTestId('topic-filter-topic-1')
    expect(visibleThreadIds()).toEqual(['tree-1', 'tree-2'])

    // 「管理分类」链接进入分类页。
    await clickTestId('threads-manage-topics')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('topics')
    expect(screen.getByTestId('topics-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '分类' })).toBeTruthy()
    expect(screen.getByTestId('topic-name-input')).toBeTruthy()

    await host.close()
  })

  it('学习脉络为空时只保留标题、说明与简洁空态，不显示筛选、管理分类或计数', async () => {
    const host = await createSystemHost({
      initial: dataOf({}),
      revision: 1,
      now: SAMPLE_NOW,
    })
    await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-threads')

    expect(screen.getByTestId('threads-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '学习脉络' })).toBeTruthy()
    expect(screen.getByTestId('tree-info-button')).toBeTruthy()
    expect(screen.getByTestId('threads-empty').textContent).toContain('还没有学习脉络。')
    expect(screen.queryByTestId('topic-filter')).toBeNull()
    expect(screen.queryByTestId('threads-manage-topics')).toBeNull()
    expect(screen.queryByTestId('threads-count')).toBeNull()
    expect(screen.queryByTestId('tree-list-count')).toBeNull()
    expect(screen.queryByTestId('tree-list')).toBeNull()

    await host.close()
  })

  it('分类页可以创建分类，并固定显示只读的未分类行', async () => {
    const { host, page } = await openSamplePage()
    await clickTestId('nav-topics')

    expect(screen.getByTestId('topics-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '分类' })).toBeTruthy()
    expect(screen.getByTestId('topics-count').textContent).toBe('1 个')
    const topicList = screen.getByTestId('topic-list')
    expect(topicList.textContent).toContain('网络基础')
    expect(topicList.textContent).toContain('1 条学习脉络')
    expect(screen.getByTestId('topic-rename-button-topic-1')).toBeTruthy()
    expect(screen.getByTestId('topic-delete-button-topic-1')).toBeTruthy()

    // 「未分类」是固定只读行：只显示名称、数量与只读标记，没有操作控件。
    const uncategorized = screen.getByTestId('uncategorized-summary')
    expect(uncategorized.textContent).toContain('未分类')
    expect(uncategorized.textContent).toContain('1 条学习脉络')
    expect(uncategorized.textContent).toContain('只读')
    expect(within(uncategorized).queryByRole('button')).toBeNull()
    expect(within(uncategorized).queryByRole('textbox')).toBeNull()
    expect(uncategorized.querySelector('input, button, select, textarea, a')).toBeNull()

    // 创建分类：列表出现新分类与 0 条学习脉络；未分类行与既有归类不变。
    await typeInto(screen.getByTestId('topic-name-input'), '缓存')
    await clickTestId('topic-create-button')
    await waitUntil(() => {
      expect(page.state().snapshot?.data.topics).toHaveLength(2)
    })
    const created = page.state().snapshot?.data.topics.find((topic) => topic.name === '缓存')
    expect(created).toBeTruthy()
    const createdId = created?.id as string
    expect(screen.getByTestId(`topic-item-${createdId}`).textContent).toContain('缓存')
    expect(screen.getByTestId(`topic-item-${createdId}`).textContent).toContain('0 条学习脉络')
    expect(screen.getByTestId('topics-count').textContent).toBe('2 个')
    expect(screen.getByTestId('feedback-message').textContent).toBe('分类已创建。')
    expect(screen.getByTestId('uncategorized-summary').textContent).toContain('1 条学习脉络')
    expect(page.state().snapshot?.data.trees.map((tree) => tree.topicId)).toEqual([
      'topic-1',
      null,
    ])

    await host.close()
  })

  it('数据页导出不写库；导入使用隐藏 input 与样式按钮，确认前不写库且可取消', async () => {
    const { host, page } = await openSamplePage()
    await clickTestId('nav-data')

    expect(screen.getByTestId('data-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '数据' })).toBeTruthy()
    const before = structuredClone(page.state().snapshot?.data)
    const revisionBefore = page.state().snapshot?.revision as number
    expect(revisionBefore).toBe(SAMPLE_REVISION)

    // 卡片正文各留一句；完整数据清单、备份建议与支持范围收进说明面板，避免重复。
    const exportCard = screen
      .getByRole('heading', { level: 3, name: '导出' })
      .closest('section')
    expect(exportCard?.textContent).toContain('打包全部学习数据为 ZIP 文件。')
    expect(exportCard?.textContent).not.toContain('包含分类')
    expect(exportCard?.textContent).not.toContain('等待保存完成')
    const importCard = screen
      .getByRole('heading', { level: 3, name: '导入' })
      .closest('section')
    expect(importCard?.textContent).toContain('导入会替换当前全部学习数据，且不可撤销。')
    expect(importCard?.textContent).not.toContain('仅支持本插件导出')
    expect(importCard?.textContent).not.toContain('建议先导出备份')

    await clickTestId('data-info-button')
    const dataInfo = screen.getByTestId('data-info-panel')
    expect(dataInfo.hasAttribute('hidden')).toBe(false)
    expect(dataInfo.textContent).toContain('复述记录')
    expect(dataInfo.textContent).toContain('建议先导出备份')
    expect(dataInfo.textContent).toContain('仅支持本插件导出的 ZIP 文件')
    expect(dataInfo.textContent).toContain('确认前不会发送导入请求')
    expect(document.activeElement).toBe(dataInfo)
    await actAndWait(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(dataInfo.hasAttribute('hidden')).toBe(true)
    expect(document.activeElement).toBe(screen.getByTestId('data-info-button'))

    // 样式化文件按钮：原生 file input 被 CSS 隐藏，可访问按钮是一个 label。
    const input = screen.getByTestId('import-input') as HTMLInputElement
    expect(input.type).toBe('file')
    expect(input.className).toContain('dsh-learning-import-input')
    const styleText = Array.from(document.querySelectorAll('style'))
      .map((style) => style.textContent ?? '')
      .join('\n')
    expect(styleText).toMatch(/\.dsh-learning-import-input\s*\{[^}]*display:\s*none/)
    const pick = screen.getByTestId('import-pick-button')
    expect(pick.tagName).toBe('LABEL')
    expect(pick.getAttribute('role')).toBe('button')
    expect(pick.getAttribute('for')).toBe(input.id)
    expect(pick.getAttribute('tabindex')).toBe('0')
    expect(pick.className).toContain('dsh-learning-button')
    expect(pick.className).toContain('dsh-learning-import-pick')
    expect(pick.textContent).toContain('选择 ZIP 文件')

    // 导出：产生 ZIP 下载，不改变 revision 与学习数据。
    expect(screen.getByTestId('export-button').textContent).toBe('导出学习数据')
    await clickTestId('export-button')
    await waitUntil(() => {
      expect(page.downloads).toHaveLength(1)
    })
    expect(page.downloads[0]?.fileName).toBe('dsh-learning-2026-01-10.zip')
    expect(page.state().snapshot?.revision).toBe(revisionBefore)
    expect(page.state().snapshot?.data).toEqual(before)
    expect(host.requests.filter((item) => item.path.endsWith('/import'))).toHaveLength(0)

    // 选择 ZIP：只打开确认弹窗；未确认前不发送导入请求，也不改变当前数据。
    const archiveData = dataOf({
      topics: [makeTopic('archive-topic', '归档分类')],
      trees: [makeTree('archive-tree', 'archive-root', 'archive-topic')],
      nodes: [
        makeNode({
          id: 'archive-root',
          treeId: 'archive-tree',
          question: '归档脉络',
          answers: [answer('archive-ans', 'ARCHIVE_ANS：归档回答。')],
        }),
      ],
    })
    const bytes = buildArchiveBytes(archiveData)
    await chooseImportFile(bytes, 'restore.zip')
    await waitUntil(() => {
      expect(screen.getByTestId('import-dialog')).toBeTruthy()
    })
    const dialog = screen.getByTestId('import-dialog')
    expect(dialog.textContent).toContain('导入将替换当前全部学习数据')
    expect(dialog.textContent).toContain('且不可撤销。')
    expect(dialog.textContent).toContain('未保存的草稿')
    expect(dialog.textContent).toContain('进行中的生成')
    // 精简后不再出现「今日」、内部锁定话术或解释性重复提示。
    expect(dialog.textContent).not.toContain('今日')
    expect(dialog.textContent).not.toContain('锁定')
    expect(dialog.textContent).not.toContain('后台刷新不会改变')
    expect(screen.getByTestId('import-file-name').textContent).toBe('restore.zip')
    expect(screen.getByTestId('import-summary').contains(screen.getByTestId('import-file-name'))).toBe(
      false,
    )
    expect(screen.getByTestId('import-expected-revision').textContent).toBe('11')
    expect(screen.getByTestId('import-summary').textContent).toContain('当前数据版本 11')
    expect(screen.getByTestId('import-summary').textContent).toContain('2 条学习脉络')
    expect(screen.getByTestId('import-digest').textContent).toContain('当前数据版本 11')
    expect(host.requests.filter((item) => item.path.endsWith('/import'))).toHaveLength(0)
    expect(host.snapshot(SHANGHAI).revision).toBe(revisionBefore)
    expect(host.snapshot(SHANGHAI).data).toEqual(before)

    // 取消导入：弹窗关闭，不写库，当前数据与视图不变。
    await clickTestId('import-cancel-button')
    expect(screen.queryByTestId('import-dialog')).toBeNull()
    expect(host.requests.filter((item) => item.path.endsWith('/import'))).toHaveLength(0)
    expect(page.state().snapshot?.revision).toBe(revisionBefore)
    expect(page.state().snapshot?.data).toEqual(before)
    expect(screen.getByTestId('learning-page').dataset.view).toBe('data')
    expect(screen.queryByText('归档脉络')).toBeNull()
    await clickTestId('nav-threads')
    expect(screen.getByTestId('tree-list').textContent).toContain('TCP 如何保证可靠传输？')
    expect(screen.getByTestId('tree-list').textContent).not.toContain('归档脉络')

    await host.close()
  })

  it('复习页默认到期标签页，切换全部复习问题后两面板互斥隐藏，且不含旧盲测块', async () => {
    const { host } = await openSamplePage()
    await clickTestId('nav-due')

    expect(screen.getByTestId('review-center-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '复习' })).toBeTruthy()
    const tablist = screen.getByTestId('review-tabs')
    expect(tablist.getAttribute('role')).toBe('tablist')
    const dueTab = screen.getByTestId('review-tab-due')
    const allTab = screen.getByTestId('review-tab-all')
    const dueSection = screen.getByTestId('due-section')
    const allSection = screen.getByTestId('queue-section')
    expect(dueTab.getAttribute('role')).toBe('tab')
    expect(allTab.getAttribute('role')).toBe('tab')
    expect(dueSection.getAttribute('role')).toBe('tabpanel')
    expect(allSection.getAttribute('role')).toBe('tabpanel')
    expect(dueTab.getAttribute('aria-controls')).toBe(dueSection.id)
    expect(allTab.getAttribute('aria-controls')).toBe(allSection.id)
    expect(dueSection.getAttribute('aria-labelledby')).toBe(dueTab.id)
    expect(allSection.getAttribute('aria-labelledby')).toBe(allTab.id)

    // 默认「到期复习」：只显示 3 道到期问题，全部复习问题面板在 DOM 中但隐藏。
    expect(dueTab.getAttribute('aria-selected')).toBe('true')
    expect(allTab.getAttribute('aria-selected')).toBe('false')
    expect(dueSection.hasAttribute('hidden')).toBe(false)
    expect(allSection.hasAttribute('hidden')).toBe(true)
    expect(screen.getByTestId('review-tab-due-count').textContent).toBe('3')
    expect(screen.getByTestId('review-tab-all-count').textContent).toBe('4')
    const dueItems = Array.from(
      screen.getByTestId('due-list').querySelectorAll<HTMLElement>('[data-testid^="due-item-"]'),
    ).map((item) => item.getAttribute('data-testid'))
    expect(dueItems).toEqual(['due-item-rq-1', 'due-item-rq-2', 'due-item-rq-4'])
    expect(screen.getByTestId('due-list').textContent).toContain('TCP 如何保证可靠传输？')
    expect(screen.getByTestId('due-list').textContent).not.toContain('序号空间有多大？')
    expect(screen.getByTestId('due-item-rq-1').textContent).toContain('分类：网络基础')
    expect(screen.getByTestId('due-item-rq-4').textContent).toContain('分类：未分类')

    // 复习页不再包含页内盲测块、盲测入口或旧的说明/队列名称。
    expect(screen.getByTestId('review-center-view').querySelector('[data-testid^="blind-"]')).toBeNull()
    expect(screen.getByTestId('review-center-view').textContent).not.toContain('盲测')
    expect(screen.getByTestId('review-center-view').textContent).not.toContain('复习队列')
    expect(screen.getByTestId('review-center-view').textContent).not.toContain('复习中心')

    // 切到「全部复习问题」：到期面板隐藏，全部面板显示 4 道问题及复习记录。
    await clickTestId('review-tab-all')
    expect(dueTab.getAttribute('aria-selected')).toBe('false')
    expect(allTab.getAttribute('aria-selected')).toBe('true')
    expect(dueSection.hasAttribute('hidden')).toBe(true)
    expect(allSection.hasAttribute('hidden')).toBe(false)
    expect(screen.getByTestId('review-queue')).toBeTruthy()
    const queueItems = Array.from(
      screen.getByTestId('review-queue').querySelectorAll<HTMLElement>('[data-testid^="queue-item-"]'),
    ).map((item) => item.getAttribute('data-testid'))
    expect(queueItems).toEqual(['queue-item-rq-1', 'queue-item-rq-2', 'queue-item-rq-4', 'queue-item-rq-3'])
    expect(screen.getByTestId('review-queue').textContent).toContain('序号空间有多大？')
    expect(screen.getByTestId('review-queue').textContent).toContain('当前间隔：14 天')
    expect(screen.getByTestId('review-records-rq-3')).toBeTruthy()
    expect(screen.getByTestId('review-records-summary-rq-3').textContent).toBe('复习记录（2）')
    expect(screen.getByTestId('review-records-rq-3').querySelectorAll('[data-testid^="review-record-"]')).toHaveLength(2)
    const emptyRecord = screen.getByTestId('review-records-empty-rq-1')
    expect(emptyRecord.textContent).toBe('暂无复习记录')
    expect(emptyRecord.closest('details')).toBeNull()
    expect(screen.queryByTestId('review-records-summary-rq-1')).toBeNull()
    expect(screen.queryByTestId('review-records-rq-1')).toBeNull()
    const rq2Record = screen
      .getByTestId('queue-item-rq-2')
      .querySelector('[data-testid^="review-record-"]')
    expect(rq2Record?.textContent).not.toContain('上次')
    const rq3Records = screen
      .getByTestId('review-records-rq-3')
      .querySelectorAll('[data-testid^="review-record-"]')
    expect(rq3Records[0]?.textContent).toContain('上次间隔 1 天')
    expect(rq3Records[0]?.textContent).not.toContain('上次到期')
    expect(rq3Records[1]?.textContent).toContain('上次间隔 7 天')
    // 非活动面板仍在 DOM 中，仅被 hidden 隐藏。
    expect(screen.getByTestId('due-section')).toBeTruthy()
    expect(screen.getByTestId('due-list')).toBeTruthy()

    // 切回「到期复习」：两面板互斥关系反转。
    await clickTestId('review-tab-due')
    expect(dueTab.getAttribute('aria-selected')).toBe('true')
    expect(allTab.getAttribute('aria-selected')).toBe('false')
    expect(dueSection.hasAttribute('hidden')).toBe(false)
    expect(allSection.hasAttribute('hidden')).toBe(true)

    await host.close()
  })

  it('盲测记录可从目录与选题页到达，并展示最近一次已保存记录', async () => {
    // 有已保存记录：记录页展示最近一次记录（bt-2：1 / 3，错题 rq-1、rq-4）。
    const { host } = await openSamplePage()
    await clickTestId('nav-blind-result')
    expect(screen.getByTestId('blind-result-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '盲测记录' })).toBeTruthy()
    expect(screen.queryByTestId('blind-result-empty')).toBeNull()
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('1')
    expect(screen.getByTestId('blind-score').textContent).toContain('/ 3')
    expect(screen.getByTestId('blind-wrong-item-rq-1')).toBeTruthy()
    expect(screen.getByTestId('blind-wrong-item-rq-4')).toBeTruthy()
    expect(screen.queryByTestId('blind-wrong-item-rq-2')).toBeNull()
    expect(screen.getByTestId('blind-wrong-list').querySelectorAll('li')).toHaveLength(2)
    expect(screen.getByTestId('blind-again')).toBeTruthy()

    // 全部已保存记录：最近一次保持主卡，其余较早记录进入历史区，包含时间、正确数与错题。
    expect(screen.getByTestId('blind-history')).toBeTruthy()
    const historyList = screen.getByTestId('blind-history-list')
    expect(
      historyList.querySelectorAll('[data-testid^="blind-history-item-"]'),
    ).toHaveLength(1)
    const older = screen.getByTestId('blind-history-item-bt-1')
    expect(older.textContent).toContain('完成时间')
    expect(older.textContent).toContain('2 / 3')
    expect(older.textContent).toContain('确认应答有什么用？')
    const olderTime = older.querySelector('time')
    expect(olderTime?.getAttribute('datetime')).toBe('2026-01-09T05:00:00.000Z')
    expect(olderTime?.textContent).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)
    expect(screen.getByTestId('blind-result-view').querySelector('time')?.textContent).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/,
    )
    expect(screen.getByTestId('blind-history-correct-bt-1').textContent).toBe('2')
    expect(screen.getByTestId('blind-history-wrong-bt-1').textContent).toContain(
      '确认应答有什么用？',
    )
    // 历史区不复用主卡的 testid，避免最近一次的结果与历史记录混在一起。
    expect(older.querySelector('[data-testid^="blind-wrong-item-"]')).toBeNull()
    expect(historyList.querySelector('[data-testid="blind-wrong-list"]')).toBeNull()
    expect(historyList.querySelector('[data-testid="blind-correct-count"]')).toBeNull()

    // 选题页的「盲测记录」链接也可到达记录页（不再只能从目录进入）。
    await clickTestId('nav-blind-start')
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    expect(screen.getByTestId('blind-select-records').textContent).toContain('盲测记录')
    await clickTestId('blind-select-records')
    expect(screen.getByTestId('blind-result-view')).toBeTruthy()
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('1')
    await host.close()
  })

  it('没有盲测记录时显示空态，空态的开始盲测入口可进入选题', async () => {
    // 空态：无已保存记录时显示空态与「开始盲测」入口。
    const emptyData = { ...createRichData(), blindTests: [] }
    const emptyHost = await createSystemHost({
      initial: emptyData,
      revision: SAMPLE_REVISION,
      now: SAMPLE_NOW,
    })
    await openPage(emptyHost, { timeZone: SHANGHAI })
    await clickTestId('nav-blind-result')
    expect(screen.getByTestId('blind-result-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '盲测记录' })).toBeTruthy()
    const empty = screen.getByTestId('blind-result-empty')
    expect(empty.textContent).toContain('还没有盲测记录。')
    expect(screen.queryByTestId('blind-correct-count')).toBeNull()
    expect(screen.queryByTestId('blind-again')).toBeNull()
    expect(screen.queryByTestId('blind-history')).toBeNull()
    await clickTestId('blind-result-open-select')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('blind-select')
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    expect(screen.getByTestId('blind-selection-count').textContent).toContain('已选择 0 道')
    expect(screen.getByTestId('blind-select-list').querySelectorAll('input[type="checkbox"]')).toHaveLength(4)
    await clickTestId('blind-select-records')
    expect(screen.getByTestId('blind-result-empty')).toBeTruthy()
    await emptyHost.close()
  })

  it('节点页提供返回学习脉络按钮，点击回到学习脉络列表', async () => {
    const { host } = await openSamplePage()
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')

    expect(screen.getByTestId('node-view')).toBeTruthy()
    const back = screen.getByTestId('node-back-to-threads')
    expect(back.tagName).toBe('BUTTON')
    expect(back.textContent).toContain('学习脉络')
    expect(back.getAttribute('title')).toBe('返回学习脉络')
    expect(screen.getByTestId('nav-threads').getAttribute('aria-current')).toBe('page')

    await clickTestId('node-back-to-threads')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('threads')
    expect(screen.getByTestId('threads-view')).toBeTruthy()
    expect(screen.queryByTestId('node-view')).toBeNull()
    expect(screen.getByTestId('tree-list')).toBeTruthy()
    expect(visibleThreadIds()).toEqual(['tree-1', 'tree-2'])
    expect(screen.getByTestId('nav-threads').getAttribute('aria-current')).toBe('page')

    await host.close()
  })

  it('新 IA 各页面的可见文本与 aria 文本都不出现旧称', async () => {
    const { host } = await openSamplePage()
    expectNoLegacyTerms()

    await clickTestId('nav-threads')
    expectNoLegacyTerms()
    await clickTestId('tree-open-tree-1')
    expectNoLegacyTerms()
    await clickTestId('node-back-to-threads')
    await clickTestId('nav-unresolved')
    expectNoLegacyTerms()
    await clickTestId('nav-due')
    expectNoLegacyTerms()
    await clickTestId('review-tab-all')
    expectNoLegacyTerms()
    await clickTestId('review-tab-due')
    await clickTestId('due-open-rq-1')
    expect(screen.getByTestId('review-session-view')).toBeTruthy()
    expectNoLegacyTerms()
    await clickTestId('review-back')
    await clickTestId('nav-topics')
    expectNoLegacyTerms()
    await clickTestId('nav-data')
    expectNoLegacyTerms()
    await clickTestId('nav-blind-result')
    expectNoLegacyTerms()
    await clickTestId('nav-overview')
    expectNoLegacyTerms()
    await clickTestId('nav-blind-start')
    expectNoLegacyTerms()
    for (const questionId of ['rq-1', 'rq-2', 'rq-4']) {
      await click(screen.getByTestId(`blind-checkbox-${questionId}`), `${questionId} 复选框`)
    }
    await clickTestId('blind-start')
    expect(screen.getByTestId('blind-session-view')).toBeTruthy()
    expectNoLegacyTerms()

    await host.close()
  })

  it('首页最近学习脉络按最新节点时间排序且最多三条，“全部学习脉络”跳到学习脉络页', async () => {
    // 在真实样例数据上追加两条更新时间更晚的学习脉络，核对排序与截断。
    const base = createRichData()
    const extended = {
      ...base,
      trees: [
        ...base.trees,
        makeTree('tree-3', 'node-6', null, '2026-01-05T00:00:00.000Z'),
        makeTree('tree-4', 'node-7', null, '2026-01-06T00:00:00.000Z'),
      ],
      nodes: [
        ...base.nodes,
        makeNode({
          id: 'node-6',
          treeId: 'tree-3',
          question: '新增近期脉络 C',
          answers: [answer('ans-6', 'ANS_6：近期回答。')],
          createdAt: '2026-01-05T00:00:00.000Z',
        }),
        makeNode({
          id: 'node-7',
          treeId: 'tree-4',
          question: '最新近期脉络 D',
          answers: [answer('ans-7', 'ANS_7：最新回答。')],
          createdAt: '2026-01-06T00:00:00.000Z',
        }),
      ],
    }
    const host = await createSystemHost({
      initial: extended,
      revision: SAMPLE_REVISION,
      now: SAMPLE_NOW,
    })
    await openPage(host, { timeZone: SHANGHAI })

    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    const recentList = screen.getByTestId('home-tree-list')
    const recentItems = within(recentList).getAllByRole('listitem')
    expect(recentItems).toHaveLength(3)
    expect(
      recentItems.map(
        (item) => item.querySelector<HTMLElement>('[data-testid^="home-tree-"]')?.getAttribute('data-testid'),
      ),
    ).toEqual(['home-tree-tree-4', 'home-tree-tree-3', 'home-tree-tree-1'])
    expect(screen.queryByTestId('home-tree-tree-2')).toBeNull()
    expect(screen.queryByTestId('home-tree-empty')).toBeNull()
    expect(screen.getByTestId('home-tree-tree-4').textContent).toContain('最新近期脉络 D')
    expect(screen.getByTestId('home-tree-tree-3').textContent).toContain('新增近期脉络 C')
    const recentFirst = screen.getByTestId('home-tree-tree-1')
    expect(recentFirst.textContent).toContain('TCP 如何保证可靠传输？')
    expect(recentFirst.textContent).toContain('网络基础')
    expect(recentFirst.textContent).toContain('未解 2')
    expect(recentFirst.textContent).toContain('到期 2')
    expect(screen.getByTestId('home-all-threads').textContent).toContain('全部学习脉络')

    // 「全部学习脉络」进入学习脉络页：完整列表仍按快照顺序列出全部四条，不受最近三条截断影响。
    await clickTestId('home-all-threads')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('threads')
    expect(screen.getByTestId('threads-view')).toBeTruthy()
    expect(screen.getByTestId('threads-count').textContent).toBe('4 条')
    expect(visibleThreadIds()).toEqual(['tree-1', 'tree-2', 'tree-3', 'tree-4'])
    expect(screen.getByTestId('tree-open-tree-2')).toBeTruthy()
    expect(screen.getByTestId('tree-open-tree-4')).toBeTruthy()
    expect(screen.getByTestId('tree-list-count').textContent).toBe('显示 4 / 4 条')
    expect(screen.queryByTestId('home-tree-list')).toBeNull()

    await host.close()
  })

  it('盲测记录按完成时间倒序展示全部记录，仅一条时不显示历史区', async () => {
    const base = createRichData()
    const reversed = { ...base, blindTests: [...base.blindTests].reverse() }
    const host = await createSystemHost({
      initial: reversed,
      revision: SAMPLE_REVISION,
      now: SAMPLE_NOW,
    })
    const page = await openPage(host, { timeZone: SHANGHAI })
    // 首页「最近盲测」与记录页共同使用按完成时间派生的最新记录，数组顺序不影响结果。
    expect(screen.getByTestId('overview-latest-blind').textContent).toContain('1 / 3')
    await clickTestId('nav-blind-result')
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('1')
    expect(screen.getByTestId('blind-wrong-item-rq-1')).toBeTruthy()
    expect(screen.getByTestId('blind-wrong-item-rq-4')).toBeTruthy()
    expect(screen.getByTestId('blind-history-item-bt-1')).toBeTruthy()
    expect(screen.getByTestId('blind-history-correct-bt-1').textContent).toBe('2')
    await page.dispose()
    await host.close()

    const singleHost = await createSystemHost({
      initial: { ...base, blindTests: base.blindTests.slice(-1) },
      revision: SAMPLE_REVISION,
      now: SAMPLE_NOW,
    })
    const singlePage = await openPage(singleHost, { timeZone: SHANGHAI })
    await clickTestId('nav-blind-result')
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('1')
    expect(screen.queryByTestId('blind-history')).toBeNull()
    expect(screen.queryByTestId('blind-history-list')).toBeNull()
    await singlePage.dispose()
    await singleHost.close()
  })

  it('未解问题按节点身份判断根节点，题面与根问题相同的子节点仍显示所属学习脉络', async () => {
    const duplicateQuestion = '同一个问题？'
    const host = await createSystemHost({
      initial: dataOf({
        trees: [makeTree('tree-dup', 'node-root')],
        nodes: [
          makeNode({
            id: 'node-root',
            treeId: 'tree-dup',
            question: duplicateQuestion,
            understanding: 'not_understood',
            answers: [answer('ans-root', '根回答。')],
          }),
          makeNode({
            id: 'node-child',
            treeId: 'tree-dup',
            parentId: 'node-root',
            anchor: { answerVersionId: 'ans-root', origin: 'selection', quote: '根回答' },
            question: duplicateQuestion,
            understanding: 'not_understood',
            answers: [answer('ans-child', '子回答。')],
          }),
        ],
      }),
      revision: 1,
      now: SAMPLE_NOW,
    })
    await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-unresolved')

    expect(screen.getByTestId('unresolved-item-node-root')).toBeTruthy()
    expect(screen.queryByTestId('unresolved-root-node-root')).toBeNull()
    expect(screen.getByTestId('unresolved-item-node-child')).toBeTruthy()
    expect(screen.getByTestId('unresolved-root-node-child').textContent).toContain(
      `所属学习脉络：${duplicateQuestion}`,
    )

    await host.close()
  })
})
