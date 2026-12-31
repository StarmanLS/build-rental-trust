// Shared by the browser checks. Signs in through the visible screens, exactly as a person would.
import {existsSync} from 'node:fs';
import type {Page} from 'playwright';
const macChrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const launchOptions={headless:true,executablePath:process.env.CHROME_EXECUTABLE||(existsSync(macChrome)?macChrome:undefined)};
export async function openTestSignIn(page:Page,origin:string){
 if(!page.url().startsWith(origin))await page.goto(origin);
 await page.getByRole('button',{name:'Continue with MyDigital ID'}).click();
 await page.getByRole('heading',{name:'Test sign-in'}).waitFor();
 await page.getByRole('heading',{name:'Choose a fictional person'}).waitFor();
}
export async function testSignIn(page:Page,origin:string,person:string){
 await openTestSignIn(page,origin);
 await page.locator('.test-people button').filter({has:page.getByText(person,{exact:true})}).first().click();
 await page.waitForURL(origin+'/');
}
/** Opens the landlord workspace, finishing first-time setup when this person has not done it yet. */
export async function openLandlord(page:Page){
 await page.getByRole('button',{name:/I’m a landlord/}).click();
 const setup=page.getByRole('heading',{name:'What should we call you?'});
 await setup.or(page.getByRole('navigation',{name:'Workspace navigation'})).first().waitFor();
 if(await setup.isVisible())await page.getByRole('button',{name:/Continue to/}).click();
 await page.getByRole('button',{name:'Overview',exact:true}).click();
}
