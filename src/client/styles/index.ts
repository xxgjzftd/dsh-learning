/**
 * 学习视图样式入口。
 *
 * 样式以真实 CSS 文件为单一来源，由构建插件以 `?raw` 读取为文本，按下列顺序拼接成
 * 一段样式文本交给页面根注入。数组顺序就是层叠顺序：先加载独立的 Markdown 与
 * 图示基础模块，再加载令牌与共享原语、页面与编辑区模块，响应式规则最后。Markdown
 * 与图示先于页面通用焦点环加载。新增模块时在此登记。
 */
import markdown from './markdown.css?raw';
import diagram from './diagram.css?raw';
import tokens from './tokens.css?raw';
import base from './base.css?raw';
import controls from './controls.css?raw';
import infotip from './infotip.css?raw';
import topbar from './topbar.css?raw';
import home from './home.css?raw';
import directory from './directory.css?raw';
import threads from './threads.css?raw';
import topics from './topics.css?raw';
import node from './node.css?raw';
import tree from './tree.css?raw';
import answer from './answer.css?raw';
import editors from './editors.css?raw';
import retell from './retell.css?raw';
import unresolved from './unresolved.css?raw';
import reviewCenter from './review-center.css?raw';
import reviewSession from './review-session.css?raw';
import blind from './blind.css?raw';
import data from './data.css?raw';
import dialog from './dialog.css?raw';
import responsive from './responsive.css?raw';

/** 按固定层叠顺序拼接后的学习视图样式文本。 */
export const learningStyles = [
  markdown,
  diagram,
  tokens,
  base,
  controls,
  infotip,
  topbar,
  home,
  directory,
  threads,
  topics,
  node,
  tree,
  answer,
  editors,
  retell,
  unresolved,
  reviewCenter,
  reviewSession,
  blind,
  data,
  dialog,
  responsive,
].join('\n');
