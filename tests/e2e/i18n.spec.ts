import { test, expect } from '@playwright/test';

test.describe('system locale',()=>{
 test.use({locale:'en-US'});
 test('first launch uses English and localizes the tool controls',async({page})=>{
   await page.goto('/#/tools/bank-card');
   await expect(page.locator('html')).toHaveAttribute('lang','en');
   await expect(page.locator('h1')).toHaveText('Bank card validation');
   await page.getByRole('textbox',{name:'Bank card number (one per line)',exact:true}).fill('4242424242424242');
   await page.keyboard.press('Control+Enter');
   await expect(page.getByRole('textbox',{name:'Result',exact:true})).toHaveValue(/"status": "pass"/);
   await expect(page.getByRole('button',{name:'Export result',exact:true})).toBeVisible();
 });
});
test('switching and reloading locale preserves workspace contents and synchronizes launcher',async({page,context})=>{
 await page.goto('/#/tools/string-join');
 await expect(page.locator('h1')).toHaveText('字符串拼接');
 await page.getByRole('textbox',{name:'输入内容',exact:true}).fill('alpha\nbeta');
 await page.keyboard.press('Control+Enter');
 await expect(page.getByRole('textbox',{name:'处理结果',exact:true})).toHaveValue('alpha, beta');
 await page.getByRole('button',{name:/偏好设置/}).click();
 await page.getByRole('combobox',{name:'界面语言',exact:true}).selectOption('en');
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.locator('h1')).toHaveText('String join');
 await page.getByRole('combobox',{name:'Interface language',exact:true}).selectOption('ja');
 await expect(page.locator('html')).toHaveAttribute('lang','ja');
 await expect(page.locator('h1')).toHaveText('文字列結合');
 await page.getByRole('combobox',{name:'表示言語',exact:true}).selectOption('en');
 await page.getByRole('button',{name:'Close preferences',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'Input',exact:true})).toHaveValue('alpha\nbeta');
 await expect(page.getByRole('textbox',{name:'Result',exact:true})).toHaveValue('alpha, beta');
 await page.locator('.aes-save-status').click();
 await page.getByRole('button',{name:'Save now',exact:true}).click();
 await expect(page.locator('.aes-save-status')).toContainText('Saved');
 await page.reload();
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.getByRole('textbox',{name:'Input',exact:true})).toHaveValue('alpha\nbeta');
 const launcher=await context.newPage();
 await launcher.goto('/?window=launcher');
 await expect(launcher.locator('html')).toHaveAttribute('lang','en');
 await expect(launcher.getByRole('textbox',{name:'Search tools',exact:true})).toBeVisible();
 await launcher.close();
});
test('legacy preferences keep theme and tool selection',async({page})=>{
 await page.addInitScript(()=>{
  if(!localStorage.getItem('my-tools.preferences.v1'))localStorage.setItem('my-tools.preferences.v1',JSON.stringify({theme:'pure-black',favorites:['json'],recent:['json'],shortcut:'CmdOrCtrl+Shift+Space',closeToTray:true,lastTool:'json'}));
 });
 await page.goto('/#/tools/json');
 await expect(page.locator('html')).toHaveAttribute('lang','zh-CN');
 await expect(page.locator('html')).toHaveAttribute('data-theme','pure-black');
 await expect(page.getByRole('button',{name:'取消收藏',exact:true})).toBeVisible();
 await page.getByRole('button',{name:/偏好设置/}).click();
 await expect(page.getByRole('combobox',{name:'界面语言',exact:true})).toHaveValue('system');
});
