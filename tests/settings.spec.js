import {test,expect} from '@playwright/test';
import {captureBrowserErrors,openFullGuide,seedApp,setServerMode} from './helpers.js';

test.beforeEach(async({page,request})=>{
  await setServerMode(request,'current');
  await seedApp(page);
});

const theme=page=>page.evaluate(()=>document.documentElement.dataset.theme||'');
const background=page=>page.evaluate(()=>getComputedStyle(document.body).backgroundColor);

test('Settings remembers System, Day, or Night and applies it before paint on reload',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await page.emulateMedia({colorScheme:'light'});
  await openFullGuide(page);
  await expect(page.locator('#settings')).toBeVisible();
  await expect(page.locator('input[name="ddmgAppearance"][value="system"]')).toBeChecked();
  expect(await theme(page)).toBe('system');
  const dayBackground=await background(page);

  await page.locator('input[name="ddmgAppearance"][value="night"]').check();
  expect(await theme(page)).toBe('night');
  expect(await background(page),'Night darkens the page even when the device is light').not.toBe(dayBackground);
  await expect(page.locator('#settingsStatus')).toContainText('Night');

  await page.reload();
  expect(await theme(page)).toBe('night');
  await expect(page.locator('input[name="ddmgAppearance"][value="night"]')).toBeChecked();

  await page.emulateMedia({colorScheme:'dark'});
  await page.locator('input[name="ddmgAppearance"][value="day"]').check();
  expect(await theme(page)).toBe('day');
  expect(await background(page),'Day stays light even when the device is dark').toBe(dayBackground);
  assertNoErrors();
});

test('turning an optional section off hides it and its links without deleting data, and turning it on restores it',async({page})=>{
  const assertNoErrors=captureBrowserErrors(page);
  await openFullGuide(page);
  await page.evaluate(()=>localStorage.setItem('ddmg-settings-test-note','kept'));
  const journalBox=page.locator('input[data-optional-section="journal"]');
  await expect(journalBox).toBeChecked();
  // ddmg-local-data-last-changed is the app's own bookkeeping stamp, rewritten on every reload; it is not saved user data.
  const before=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(key=>!key.includes('sections-off')&&key!=='ddmg-local-data-last-changed').sort().map(key=>[key,localStorage.getItem(key)])));

  await journalBox.uncheck();
  await expect(page.locator('#journal')).toBeHidden();
  await expect(page.locator('.nav a[href="#journal"]')).toBeHidden();
  await page.locator('#openGlobalFind:visible').click();
  await page.locator('#globalFindInput').fill('field journal');
  await expect(page.locator('#findStatus')).not.toHaveText('Suggested destinations');
  const findTexts=await page.locator('#findResults .find-result').allInnerTexts();
  const findTitles=await page.locator('#findResults .find-result strong').allInnerTexts();
  expect(findTitles,`Find offers the hidden Field journal section. Results: ${JSON.stringify(findTexts)}`).not.toContain('Field journal');
  await page.locator('#closeFind').click();

  await page.reload();
  await expect(page.locator('#journal')).toBeHidden();
  await expect(page.locator('input[data-optional-section="journal"]')).not.toBeChecked();

  await page.locator('input[data-optional-section="journal"]').check();
  await expect(page.locator('#journal')).toBeVisible();
  const after=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(key=>!key.includes('sections-off')&&key!=='ddmg-local-data-last-changed').sort().map(key=>[key,localStorage.getItem(key)])));
  expect(after,'hiding and restoring a section changes no saved data').toEqual(before);
  assertNoErrors();
});

test('Settings help offers updates, changes, and feedback links that open for the user to submit',async({page})=>{
  await openFullGuide(page);
  const links=page.locator('#settings .settings-links a');
  await expect(links).toHaveText(['Check for updates','See what changed','Request a feature','Make a suggestion','Report a bug']);
  await expect(links.first()).toHaveAttribute('href','#version-about');
  for(const index of [2,3,4]){
    await expect(links.nth(index)).toHaveAttribute('href',/^https:\/\/github\.com\/DonDowns\/mountain-guide\/issues\/new\?/);
    await expect(links.nth(index)).toHaveAttribute('target','_blank');
  }
  await expect(page.locator('#settings .settings-tour li')).toHaveCount(5);
  await page.locator('#openGlobalFind:visible').click();
  await page.locator('#globalFindInput').fill('dark mode');
  await expect(page.locator('#findResults .find-result').first()).toContainText('Settings');
});
