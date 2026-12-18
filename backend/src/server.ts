import { createApp } from './app.js';
import { parsePort } from './config.js';

const port = parsePort(process.env.PORT);

createApp().listen(port, (error) => {
  if (error) throw error;
  console.log(`Backend: http://localhost:${port}`);
});
