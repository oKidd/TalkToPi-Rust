declare module 'highlight.js/lib/core' {
  const highlighter: {
    registerLanguage(name: string, language: (hljs: unknown) => unknown): void;
    highlight(code: string, options: { language: string; ignoreIllegals?: boolean }): { value: string };
  };
  export default highlighter;
}
declare module 'highlight.js/lib/languages/*' {
  const language: (hljs: unknown) => unknown;
  export default language;
}
