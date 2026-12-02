/// <reference types="nativewind/types" />

// TS 6 checks side-effect imports; lets `import "../../global.css"` typecheck.
declare module "*.css";
