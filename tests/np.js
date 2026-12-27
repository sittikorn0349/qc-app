// Makes a project through "ตั้งโครงการ" (#/newproject) one step after another, as a person does. The page must be open already.
async function newProject(page, o) {
  if (o.tpl) await page.click(`#qa-main [role=radio][data-v="${o.tpl}"]`);
  await page.fill('input[aria-label="ชื่อโครงการ"]', o.name);
  await page.click('#qa-np-next');
  if (o.floors != null) await page.fill('input[aria-label="จำนวนชั้น"]', String(o.floors));
  if (o.lag != null) await page.fill('#qa-np-lag', String(o.lag));
  for (let i = 0; i < 5; i++) {
    const last = (await page.textContent('#qa-np-next')) === 'สร้างโครงการ';
    await page.click('#qa-np-next');
    if (last) return;
  }
  throw new Error('newProject: never reached the last step');
}
module.exports = { newProject };
