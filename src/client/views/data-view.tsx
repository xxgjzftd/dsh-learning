import { useId, useRef, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react';
import type { LearningActions, LearningClientState } from '../contracts';
import { UploadIcon } from './icons';
import { InfoTip } from './info-tip';

/**
 * 数据管理页。
 *
 * 导出区等待写队列清空后打包全部学习数据；导入区用样式化的文件选择入口选择 ZIP，
 * 选择后由控制器打开全局导入确认弹窗，确认前不会发送请求或修改数据。
 */
export function DataView({
  state,
  actions,
}: {
  state: LearningClientState;
  actions: LearningActions;
}): ReactElement {
  const importId = useId();
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const exportDisabled =
    state.exporting || state.importing || state.importConfirm !== null;
  const importDisabled =
    state.importing || state.exporting || state.importConfirm !== null;

  const handleImportFile = (event: ChangeEvent<HTMLInputElement>): void => {
    const input = event.currentTarget;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (file === null) {
      return;
    }
    void actions.beginImport(file, file.name);
  };

  const handlePickKeyDown = (event: KeyboardEvent<HTMLLabelElement>): void => {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }
    event.preventDefault();
    if (!importDisabled) {
      importInputRef.current?.click();
    }
  };

  return (
    <section className="dsh-learning-view dsh-learning-data-view" data-testid="data-view">
      <div className="dsh-learning-page-head">
        <div className="dsh-learning-heading-row">
          <h2 className="dsh-learning-view-title">数据</h2>
          <InfoTip
            label="数据说明"
            title="数据说明"
            triggerTestId="data-info-button"
            panelTestId="data-info-panel"
          >
            <p className="dsh-learning-info-text">
              {'导出会把全部学习数据打包为 ZIP 文件，包含分类、学习脉络、节点、回答版本、图示、复述记录、复习问题与盲测记录。导出会等待当前保存完成，不会修改学习数据。'}
            </p>
            <p className="dsh-learning-info-text">
              {'导入会替换当前全部学习数据，且不可撤销；仅支持本插件导出的 ZIP 文件。当前未保存的草稿、编辑器内容与进行中的生成会在导入成功后清除，旧复习会话与旧盲测会话也会清空。建议先导出备份。'}
            </p>
            <p className="dsh-learning-info-text">
              选择 ZIP 后会先打开确认弹窗，确认前不会发送导入请求，也不会修改学习数据。
            </p>
          </InfoTip>
        </div>
      </div>

      <section
        className="dsh-learning-data-card"
        aria-labelledby="dsh-learning-data-export-heading"
      >
        <div className="dsh-learning-data-card-head">
          <h3 id="dsh-learning-data-export-heading" className="dsh-learning-section-title">
            导出
          </h3>
        </div>
        <p className="dsh-learning-data-card-text">打包全部学习数据为 ZIP 文件。</p>
        <div className="dsh-learning-data-card-actions">
          <button
            type="button"
            className="dsh-learning-button"
            disabled={exportDisabled}
            aria-busy={state.exporting}
            onClick={() => void actions.exportArchive()}
            data-testid="export-button"
          >
            <span role="status" aria-live="polite">
              {state.exporting ? '正在导出…' : '导出学习数据'}
            </span>
          </button>
        </div>
      </section>

      <section
        className="dsh-learning-data-card"
        aria-labelledby="dsh-learning-data-import-heading"
      >
        <div className="dsh-learning-data-card-head">
          <h3 id="dsh-learning-data-import-heading" className="dsh-learning-section-title">
            导入
          </h3>
        </div>
        <p className="dsh-learning-data-card-text dsh-learning-data-card-warning">
          导入会替换当前全部学习数据，且不可撤销。
        </p>
        <div className="dsh-learning-data-card-actions">
          <input
            ref={importInputRef}
            id={importId}
            className="dsh-learning-import-input"
            type="file"
            accept=".zip,application/zip,application/x-zip-compressed"
            disabled={importDisabled}
            data-testid="import-input"
            onChange={handleImportFile}
          />
          <label
            htmlFor={importId}
            className="dsh-learning-button dsh-learning-import-pick"
            role="button"
            tabIndex={0}
            aria-disabled={importDisabled}
            onClick={(event) => {
              if (importDisabled) {
                event.preventDefault();
              }
            }}
            onKeyDown={handlePickKeyDown}
            data-testid="import-pick-button"
          >
            <UploadIcon />
            <span>选择 ZIP 文件</span>
          </label>
        </div>
      </section>
    </section>
  );
}

export default DataView;
