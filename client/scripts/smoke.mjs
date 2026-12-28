import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const clientDir = resolve(scriptDir, '..');
const appUrl = process.env.SMOKE_URL || 'http://localhost:5173';
const apiBase = process.env.SMOKE_API_URL || 'http://localhost:3000/api';
const screenshotDir =
  process.env.SMOKE_SCREENSHOT_DIR || join(clientDir, 'smoke-artifacts');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.BROWSER_PATH,
    process.platform === 'win32' && process.env.PROGRAMFILES
      ? join(process.env.PROGRAMFILES, 'Google', 'Chrome', 'Application', 'chrome.exe')
      : null,
    process.platform === 'win32' && process.env['PROGRAMFILES(X86)']
      ? join(process.env['PROGRAMFILES(X86)'], 'Google', 'Chrome', 'Application', 'chrome.exe')
      : null,
    process.platform === 'win32' && process.env.LOCALAPPDATA
      ? join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')
      : null,
    process.platform === 'win32' && process.env['PROGRAMFILES(X86)']
      ? join(process.env['PROGRAMFILES(X86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe')
      : null,
    process.platform === 'win32' && process.env.PROGRAMFILES
      ? join(process.env.PROGRAMFILES, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
      : null,
    process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : null,
    process.platform === 'darwin'
      ? '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
      : null,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean);

  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

async function waitForService(check, label, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      if (await check()) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 300));
  }
  throw new Error(
    `${label} 未就绪（${appUrl} / ${apiBase}）。请先启动 server 与 client。${
      lastError ? ` 最后错误：${lastError.message}` : ''
    }`,
  );
}

async function checkClientReady() {
  const response = await fetch(appUrl);
  return response.ok;
}

async function checkServerReady() {
  const response = await fetch(`${apiBase}/games/__smoke_probe__`);
  const body = await response.json().catch(() => null);
  return response.status === 404 && body?.code === 'GAME_NOT_FOUND';
}

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
    viewportWidth: window.innerWidth,
  }));
  assert(
    metrics.documentWidth <= metrics.viewportWidth + 1 &&
      metrics.bodyWidth <= metrics.viewportWidth + 1,
    `${label} 出现横向溢出：${JSON.stringify(metrics)}`,
  );
  return metrics;
}

let browser;

try {
  await Promise.all([
    waitForService(checkServerReady, '后端服务'),
    waitForService(checkClientReady, '前端服务'),
  ]);

  const executablePath = findBrowserExecutable();
  assert(
    executablePath,
    '未找到本机 Chrome/Edge，可设置环境变量 CHROME_PATH 后重试',
  );

  mkdirSync(screenshotDir, { recursive: true });

  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const context = await browser.newContext({
    viewport: { width: 1024, height: 768 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(appUrl, { waitUntil: 'domcontentloaded' });
  await page.getByText('轮到你叫分', { exact: true }).waitFor({ timeout: 15000 });

  const biddingMetrics = await assertNoHorizontalOverflow(page, '叫分牌桌');
  assert(
    (await page.getByRole('img', { name: '牌背' }).count()) === 3,
    '叫分阶段底牌应显示 3 张牌背',
  );
  assert(
    (await page.locator('.hand-cards button').count()) === 17,
    '初始手牌应为 17 张',
  );
  await page.screenshot({ path: join(screenshotDir, '01-bidding.png') });

  const [bidResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && response.url().endsWith('/bid'),
    ),
    page.getByRole('button', { name: '3 分', exact: true }).click(),
  ]);
  assert(bidResponse.status() === 200, `叫分请求失败：HTTP ${bidResponse.status()}`);

  await page.getByText('轮到你出牌', { exact: true }).waitFor({ timeout: 15000 });
  assert(
    (await page.locator('.hand-cards button').count()) === 20,
    '叫 3 分后地主手牌应为 20 张',
  );
  assert(
    (await page.locator('.bottom-cards .playing-card--back').count()) === 0,
    '确定地主后底牌应翻开',
  );
  assert(
    (await page.locator('.bottom-cards .playing-card').count()) === 3,
    '底牌区应展示 3 张牌',
  );
  await page.getByText('归 你', { exact: true }).waitFor();
  const playingMetrics = await assertNoHorizontalOverflow(page, '20 张手牌牌桌');
  await page.screenshot({ path: join(screenshotDir, '02-playing.png') });

  const handButtons = page.locator('.hand-cards button');
  const labels = await handButtons.evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute('aria-label') || ''),
  );
  const firstCard = labels[0].split(' 第 ')[0];
  const secondIndex = labels.findIndex(
    (label, index) => index > 0 && label.split(' 第 ')[0] !== firstCard,
  );
  assert(secondIndex > 0, '未找到不同点数的第二张手牌');

  await handButtons.nth(0).click();
  await handButtons.nth(secondIndex).click();
  assert(
    (await handButtons.nth(0).getAttribute('aria-pressed')) === 'true' &&
      (await handButtons.nth(secondIndex).getAttribute('aria-pressed')) === 'true',
    '两张不同点数手牌应独立选中',
  );
  await page.screenshot({ path: join(screenshotDir, '02b-selected.png') });

  const [invalidPlayResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && response.url().endsWith('/play'),
    ),
    page.getByRole('button', { name: '出牌（已选 2 张）', exact: true }).click(),
  ]);
  assert(
    invalidPlayResponse.status() === 400,
    `非法出牌应返回 400，实际 ${invalidPlayResponse.status()}`,
  );

  const alert = page.getByRole('alert');
  await alert.waitFor({ state: 'visible' });
  const alertText = (await alert.textContent()) || '';
  assert(
    alertText.includes('INVALID_CARD_TYPE'),
    `错误提示应展示 INVALID_CARD_TYPE，实际：${alertText}`,
  );
  assert(
    (await handButtons.nth(0).getAttribute('aria-pressed')) === 'true' &&
      (await handButtons.nth(secondIndex).getAttribute('aria-pressed')) === 'true',
    '牌型错误后应保留选中态',
  );
  await page.screenshot({ path: join(screenshotDir, '02c-error-toast.png') });

  await page.getByRole('button', { name: '关闭提示', exact: true }).click();
  await handButtons.nth(0).click();
  await handButtons.nth(secondIndex).click();

  let turns = 0;
  for (; turns < 120; turns += 1) {
    const finishedDialog = page.getByRole('dialog', { name: '对局结束' });
    if (await finishedDialog.isVisible().catch(() => false)) break;

    await page.getByText('轮到你出牌', { exact: true }).waitFor({ timeout: 10000 });
    const passButton = page.getByRole('button', { name: '不出', exact: true });
    const isLeading = await passButton.isDisabled();

    if (isLeading) {
      await handButtons.first().click();
      const [playResponse] = await Promise.all([
        page.waitForResponse(
          (response) =>
            response.request().method() === 'POST' && response.url().endsWith('/play'),
        ),
        page.getByRole('button', { name: /^出牌/ }).click(),
      ]);
      assert(playResponse.status() === 200, `出牌失败：HTTP ${playResponse.status()}`);
    } else {
      const [passResponse] = await Promise.all([
        page.waitForResponse(
          (response) =>
            response.request().method() === 'POST' && response.url().endsWith('/pass'),
        ),
        passButton.click(),
      ]);
      assert(passResponse.status() === 200, `Pass 失败：HTTP ${passResponse.status()}`);
    }

    await page.waitForFunction(
      () => {
        const status = document.querySelector('.status-pill')?.textContent ?? '';
        return !status.includes('等待') || status.includes('本局结束');
      },
      null,
      { timeout: 10000 },
    );
  }

  const resultDialog = page.getByRole('dialog', { name: '对局结束' });
  await resultDialog.waitFor({ state: 'visible', timeout: 10000 });
  const headline =
    (await resultDialog.locator('.result-modal__headline').textContent())?.trim() ?? '';
  assert(
    headline === '胜利' || headline === '惜败',
    `结果弹层应展示胜利或惜败，实际：${headline || '空'}`,
  );
  assert(turns < 120, '完整对局超过 120 个回合仍未结束');
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(screenshotDir, '03-result.png') });

  await page.getByRole('button', { name: '查看牌桌', exact: true }).click();
  await resultDialog.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: '再来一局', exact: true }).waitFor();

  const [replayResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        response.url().endsWith('/api/games'),
    ),
    page.getByRole('button', { name: '再来一局', exact: true }).click(),
  ]);
  assert(replayResponse.status() === 201, `再来一局失败：HTTP ${replayResponse.status()}`);
  await page.getByText('轮到你叫分', { exact: true }).waitFor({ timeout: 15000 });
  assert(
    (await page.locator('.hand-cards button').count()) === 17,
    '新局手牌应重置为 17 张',
  );
  assert(
    (await page.getByRole('img', { name: '牌背' }).count()) === 3,
    '新局底牌应重新显示 3 张牌背',
  );

  assert(
    pageErrors.length === 0,
    `页面出现未捕获异常：${pageErrors.join(' | ')}`,
  );

  console.log('[smoke] 初始叫分：17 张手牌 + 3 张底牌牌背，无横向溢出');
  console.log(
    `[smoke] 叫 3 分：地主 20 张、底牌翻开；布局 ${playingMetrics.documentWidth}/${biddingMetrics.documentWidth}px <= ${playingMetrics.viewportWidth}px`,
  );
  console.log('[smoke] 非法出牌：INVALID_CARD_TYPE 可见提示，选中态保留');
  console.log(`[smoke] 完整对局结束：${headline}，结果弹层正常`);
  console.log('[smoke] 查看牌桌 + 再来一局：新局 17 张手牌，正常');
  console.log(
    `[smoke] 截图：${join(screenshotDir, '01-bidding.png')} / 02-playing.png / 02b-selected.png / 02c-error-toast.png / 03-result.png`,
  );
  console.log('SMOKE PASS');
} catch (error) {
  console.error(`SMOKE FAIL: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  if (browser) {
    await browser.close();
  }
}
