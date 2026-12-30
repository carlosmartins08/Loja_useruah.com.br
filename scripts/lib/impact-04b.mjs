export const recoveryDomain = {
  name: 'experimental_orders_04b',
  patterns: [
    /^scripts\/(lib\/storage-[\w-]+|ops\/storage|ops\/dev-local|db\/(c2|d3|visual))\.mjs$/,
    /^(docker-compose\.(c1|dev)\.yml|tests\/storage-.*\.test\.mjs)$/,
    /^app\/api\/experimental\/session\//,
    /^(app\/layout|context\/KProvider|components\/commerce\/(DesignCommerce|Simulation))\.tsx$/,
    /^lib\/(p04-.*|mysql-runtime|pilot-store|dev-store|k-session|k-quote|c2-display|storefront-view-models)\.ts$/,
    /^scripts\/(db\/(p04b?|c1|mysql-migrate)|qa\/(qa-)?p04b[^/]*)\.(mjs|cjs)$/,
    /^tests\/(04b-|p04-|k-provider\.|k-quote\.)/,
    /^(middleware\.ts|package\.json|\.github\/workflows\/quality-and-smoke\.yml|scripts\/(lib\/impact-04b|gates\/(impact-check|premerge))\.mjs)$/,
  ],
  requiredChecks: ['check', 'pr:gate', 'test:04b'],
};
