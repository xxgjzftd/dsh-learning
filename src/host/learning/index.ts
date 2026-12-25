/**
 * Host 学习服务入口。
 *
 * 导出学习存储的创建接口、实例类型与存储窄契约。归档与接口层只通过本入口使用学习服务。
 */

export {
  LearningStore,
  createLearningStore,
  type ImportDataRequest,
  type LearningClock,
  type LearningStoreOptions,
} from './learning-store';
export {
  LEARNING_DOMAIN_NAME,
  LEARNING_DOMAIN_SPEC,
  LEARNING_DOMAIN_VERSION,
  LEARNING_STATE_RECORD,
  LEARNING_STATE_TABLE,
  type LearningDomainSpec,
  type LearningStorageDomain,
  type LearningStorageFacility,
  type LearningStorageTable,
} from './storage';
