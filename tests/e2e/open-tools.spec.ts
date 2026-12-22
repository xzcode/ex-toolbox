import { test, expect, type Page } from '@playwright/test';

const top = (page: Page) => page.getByRole('tablist', { name: '已打开的工具' });
const tabs = (page: Page) => top(page).getByRole('tab');
const heading = (page: Page) => page.locator('h1');
const content = (page: Page, name = '输入内容') => page.getByRole('textbox', { name, exact: true });
const result = (page: Page) => content(page, '处理结果');
async function sidebar(page: Page, name: string) {
  await page.locator('.sidebar .navigation-scroll').getByRole('button', { name, exact: true }).first().click();
  await expect(heading(page)).toHaveText(name);
}
test('cross-tool tabs preserve inputs, results, inner selection and persisted tool order', async ({ page }, info) => {
  await page.goto('/#/tools/json');
  await expect(heading(page)).toHaveText('JSON 工作台');
  await expect(tabs(page)).toHaveCount(1);
  await content(page,'JSON 输入').fill('{"kept":42}');
  await page.keyboard.press('Control+Enter');
  await expect(result(page)).toHaveValue('{\n  "kept": 42\n}');
  await sidebar(page,'Base64 编解码');
  await content(page).fill('first');
  await page.keyboard.press('Control+Enter');
  await expect(result(page)).toHaveValue('Zmlyc3Q=');
  await page.getByRole('button',{name:'新建标签',exact:true}).click();
  await content(page).fill('second');
  await page.keyboard.press('Control+Enter');
  await expect(result(page)).toHaveValue('c2Vjb25k');
  await sidebar(page,'字符串拼接');
  await content(page).fill('alpha\nbeta');
  await page.keyboard.press('Control+Enter');
  await expect(result(page)).toHaveValue('alpha, beta');
  await expect(tabs(page)).toHaveText(['JSON 工作台','Base64 编解码','字符串拼接']);
  await top(page).getByRole('tab',{name:'JSON 工作台',exact:true}).click();
  await expect(content(page,'JSON 输入')).toHaveValue('{"kept":42}');
  await expect(result(page)).toHaveValue('{\n  "kept": 42\n}');
  await top(page).getByRole('tab',{name:'Base64 编解码',exact:true}).click();
  await expect(content(page)).toHaveValue('second');
  await expect(result(page)).toHaveValue('c2Vjb25k');
  await expect(page.getByRole('tablist',{name:'工具标签页'}).getByRole('tab')).toHaveCount(2);
  await page.locator('.aes-save-status').click();
  await page.getByRole('button',{name:'立即保存',exact:true}).click();
  await expect(page.locator('.aes-save-status')).toContainText('已保存');
  await page.reload();
  await expect(tabs(page)).toHaveText(['JSON 工作台','Base64 编解码','字符串拼接']);
  await expect(top(page).getByRole('tab',{name:'Base64 编解码',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(content(page)).toHaveValue('second');
  const layout=await page.evaluate(()=>{
    const box=(selector:string)=>document.querySelector(selector)!.getBoundingClientRect();
    return { top:box('.compact-topbar').height, heading:box('.compact-tool-heading').height,
      workbenchOffset:box('.tool-workbench').top-box('.compact-topbar').top };
  });
  expect(layout.top).toBeLessThanOrEqual(44);
  expect(layout.heading).toBeLessThanOrEqual(34);
  expect(layout.workbenchOffset).toBeLessThanOrEqual(100);
  await page.screenshot({path:info.outputPath('compact-tool-tabs.png')});
});
test('closing a tool group restores its archived sessions, and plus opens another tool', async ({ page }) => {
  await page.goto('/#/tools/string-join');
  await expect(tabs(page)).toHaveText(['字符串拼接']);
  await content(page).fill('archived text');
  await sidebar(page,'Base64 编解码');
  await content(page).fill('base64 input');
  await top(page).getByRole('tab',{name:'字符串拼接',exact:true}).click();
  await expect(content(page)).toHaveValue('archived text');
  await top(page).getByRole('button',{name:'关闭工具 字符串拼接',exact:true}).click();
  await expect(tabs(page)).toHaveText(['Base64 编解码']);
  await expect(heading(page)).toHaveText('Base64 编解码');
  await expect(content(page)).toHaveValue('base64 input');
  await expect(top(page).locator('.opened-tool-close')).toHaveCount(0);
  await page.getByLabel('历史范围').selectOption('all');
  await page.getByLabel('历史类型').selectOption('closed');
  await page.getByRole('button',{name:'恢复历史 字符串拼接 1',exact:true}).click();
  await expect(heading(page)).toHaveText('字符串拼接');
  await expect(content(page)).toHaveValue('archived text');
  await expect(tabs(page)).toHaveText(['Base64 编解码','字符串拼接']);
  await page.getByRole('button',{name:'打开其他工具',exact:true}).click();
  const search=page.getByRole('dialog').getByRole('textbox',{name:'搜索工具',exact:true});
  await search.fill('JSON 工作台');
  await page.keyboard.press('Enter');
  await expect(heading(page)).toHaveText('JSON 工作台');
  await expect(tabs(page)).toHaveCount(3);
});
test('overflowing tool groups stay in a single horizontal bar with keyboard navigation', async ({page})=>{
  await page.setViewportSize({width:980,height:800});
  await page.goto('/#/tools/json');
  await expect(heading(page)).toHaveText('JSON 工作台');
  for(const name of ['字符串拼接','Base64 编解码','URL 工具','文本处理','AES 加解密','时间戳转换'])await sidebar(page,name);
  await expect(tabs(page)).toHaveCount(7);
  await expect(page.getByRole('button',{name:'向左滚动工具标签',exact:true})).toBeEnabled();
  const overflow=await top(page).evaluate(el=>({scrollWidth:el.scrollWidth,width:el.clientWidth,scrollLeft:el.scrollLeft,rows:new Set(Array.from(el.children,c=>c.getBoundingClientRect().top)).size}));
  expect(overflow.scrollWidth).toBeGreaterThan(overflow.width);
  expect(overflow.scrollLeft).toBeGreaterThan(0);
  expect(overflow.rows).toBe(1);
  const active=top(page).getByRole('tab',{name:'时间戳转换',exact:true});
  await active.focus();
  await active.press('Home');
  await expect(heading(page)).toHaveText('JSON 工作台');
  await expect(top(page).getByRole('tab',{name:'JSON 工作台',exact:true})).toHaveAttribute('aria-selected','true');
  await expect.poll(()=>top(page).evaluate(el=>el.scrollLeft)).toBeLessThanOrEqual(1);
});

test('workspace stays free of recommendation cards and both add buttons stay beside the visible tabs', async ({page}) => {
  await page.goto('/#/tools/json');
  await expect(heading(page)).toHaveText('JSON 工作台');
  await expect(result(page)).toHaveValue(/EX Toolbox/);
  await expect(page.locator('.quick-access, .quick-card, .quick-grid')).toHaveCount(0);
  await expect(page.locator('.privacy-note')).toBeVisible();
  await expect(page.getByRole('button',{name:'批量处理',exact:true})).toBeVisible();
  const checkAdjacency = async (strip: string, add: string, maxGap: number) => {
    const layout=await page.evaluate(([strip,add]) => {
      const bar=document.querySelector(strip)!;
      const button=document.querySelector(add)!;
      const last=bar.lastElementChild!.getBoundingClientRect();
      const br=button.getBoundingClientRect(), sr=bar.getBoundingClientRect();
      return {gap:br.left-Math.min(last.right,sr.right), width:br.width, height:br.height,
        overflow:bar.scrollWidth>bar.clientWidth+1, right:br.right};
    },[strip,add] as [string,string]);
    expect(layout.gap).toBeGreaterThanOrEqual(-1);
    expect(layout.gap).toBeLessThanOrEqual(maxGap);
    expect(layout.width).toBe(28);
    expect(layout.height).toBe(28);
    expect(layout.right).toBeLessThanOrEqual(page.viewportSize()!.width);
    return layout;
  };
  await checkAdjacency('.opened-tools-strip','.opened-tool-add',10);
  await checkAdjacency('.aes-tabs','.aes-add-tab',10);
  await page.getByRole('button',{name:'新建标签',exact:true}).click();
  await expect(page.locator('.aes-tabs').getByRole('tab')).toHaveCount(2);
  await checkAdjacency('.aes-tabs','.aes-add-tab',10);
  await page.getByRole('button',{name:'打开其他工具',exact:true}).click();
  const search=page.getByRole('dialog').getByRole('textbox',{name:'搜索工具',exact:true});
  await search.fill('Base64');
  await page.keyboard.press('Enter');
  await expect(heading(page)).toHaveText('Base64 编解码');
  await expect(tabs(page)).toHaveCount(2);
  await checkAdjacency('.opened-tools-strip','.opened-tool-add',10);
  // The existing history drawer overlays the workspace at narrow widths.
  // Close it before testing the workbench's own overflow behavior.
  const historyToggle=page.getByRole('button',{name:'历史记录',exact:true});
  if(await historyToggle.getAttribute('aria-expanded')==='true')await historyToggle.click();
  await page.setViewportSize({width:980,height:800});
  for(const name of ['字符串拼接','URL 工具','文本处理','AES 加解密','时间戳转换'])await sidebar(page,name);
  await expect(tabs(page)).toHaveCount(7);
  await expect(page.getByRole('button',{name:'向左滚动工具标签',exact:true})).toBeEnabled();
  expect((await checkAdjacency('.opened-tools-strip','.opened-tool-add',40)).overflow).toBe(true);
  const add=page.getByRole('button',{name:'新建标签',exact:true});
  for(let n=1;n<16;n++)await add.click();
  await expect(page.locator('.aes-tabs').getByRole('tab')).toHaveCount(16);
  expect((await checkAdjacency('.aes-tabs','.aes-add-tab',12)).overflow).toBe(true);
  await expect(page.getByLabel('快速切换标签')).toBeVisible();
  await add.click();
  await expect(page.locator('.aes-tabs').getByRole('tab')).toHaveCount(17);
  await page.getByRole('button',{name:'打开其他工具',exact:true}).click();
  await expect(page.getByRole('dialog').getByRole('textbox',{name:'搜索工具',exact:true})).toBeVisible();
});
