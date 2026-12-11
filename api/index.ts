import { createApp } from '../server/src/app.js';
import knowledgeBase from '../server/generated/knowledge-base.mjs';

const app = createApp();
app.locals.knowledgeBase = knowledgeBase;

// Vercel owns the HTTP listener. server/src/index.ts remains the local app.listen entry point.
export default app;
