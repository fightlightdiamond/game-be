import { withMermaid } from 'vitepress-plugin-mermaid';

export default withMermaid({
  base: process.env.GITHUB_PAGES === 'true' ? '/game-be/' : '/',
  title: 'bet-herox',
  description: 'Running model, service cut, and operations',
  lang: 'en',
  cleanUrls: true,
  themeConfig: {
    nav: [
      { text: 'Domain', link: '/domain/v2/README' },
      { text: 'System', link: '/system/distributed-v2' },
      { text: 'Operations', link: '/operations/k8s-deploy-guide' },
    ],
    sidebar: [
      {
        text: 'Running model',
        items: [
          { text: 'Reading order', link: '/domain/v2/README' },
          { text: 'Domain theory', link: '/domain/v2/domain-theory' },
          { text: 'Strategic design', link: '/domain/v2/strategic-design' },
          { text: 'Concepts', link: '/domain/v2/concepts' },
          { text: 'Language', link: '/domain/v2/ubiquitous-language' },
          { text: 'Tactical design', link: '/domain/v2/tactical-design' },
        ],
      },
      {
        text: 'Running cut',
        items: [
          { text: 'Service cut', link: '/system/distributed-v2' },
          { text: 'Move order', link: '/system/distributed-v2-plan' },
          { text: 'Handbook', link: '/system/handbook-coverage-plan' },
          { text: 'BFF', link: '/system/bff-plan' },
          { text: 'Dead code', link: '/system/dead-code-plan' },
          { text: 'UML diagrams', link: '/system/uml' },
        ],
      },
      {
        text: 'Operations',
        items: [
          { text: 'Deploy', link: '/operations/k8s-deploy-guide' },
          { text: 'Infra plan', link: '/operations/k8s-infra-plan' },
          { text: 'Monitoring', link: '/operations/k8s-monitoring-guide' },
          { text: 'Monitoring plan', link: '/operations/k8s-monitoring-plan' },
          { text: 'Hardening plan', link: '/operations/k8s-hardening-plan' },
          { text: 'Production plan', link: '/operations/k8s-production-plan' },
          { text: 'Runbook', link: '/operations/ops-runbook' },
        ],
      },
      {
        text: 'Version 1 record',
        items: [
          { text: 'Reading order', link: '/domain/v1/README' },
          { text: 'Domain theory', link: '/domain/v1/domain-theory' },
          { text: 'Strategic design', link: '/domain/v1/strategic-design' },
          { text: 'Concepts', link: '/domain/v1/concepts' },
          { text: 'Language', link: '/domain/v1/ubiquitous-language' },
          { text: 'Tactical design', link: '/domain/v1/tactical-design' },
          { text: 'Refactor plan', link: '/domain/v1/refactor-plan' },
        ],
      },
      {
        text: 'Snapshot',
        items: [
          { text: 'Evaluation', link: '/record/ddd-evaluation' },
          { text: 'SA Learning Roadmap', link: '/record/sa-learning-roadmap' },
          { text: '1 million requests', link: '/record/mot-trieu-request' },
          { text: 'Empty response record', link: '/record/localhost-1m-rps' },
          { text: 'The person who set the question', link: '/record/nguoi-ra-de' },
        ],
      },
    ],
    search: { provider: 'local' },
    outline: { level: [2, 3] },
  },
});
