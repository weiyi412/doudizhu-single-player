import { createApp } from './app.js';

const port = Number(process.env.PORT) || 3000;
const app = createApp();

app.listen(port, () => {
  console.log(`斗地主后端已启动：http://localhost:${port}`);
});
