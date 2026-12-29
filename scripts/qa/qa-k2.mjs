import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

function code(owner) {
  return execFileSync(process.execPath,['scripts/db/k-code.mjs',owner],{encoding:'utf8'}).trim();
}

export async function identity({ context, page, width, check, folder, base }) {
  const state = async (target, who) => {
    await target.getByRole('heading',{name:who ? 'Consumidor '+who : 'Visitante',exact:true}).waitFor();
    await target.getByText('Atualizando carrinho…').first().waitFor({state:'hidden'});
  };
  const login = async owner => {
    await state(page,null);
    await page.getByLabel('Código de acesso').fill(code(owner));
    await page.getByRole('button',{name:'Entrar',exact:true}).click();
    await state(page,owner);
  };
  const logout = async () => {
    await page.getByRole('button',{name:'Sair',exact:true}).click();
    await state(page,null);
    assert.equal(await page.locator('[data-cart-sku]').count(),0);
  };
  const second = await context.newPage();
  await second.goto(base+'/cart');
  await state(second,null);
  await page.getByLabel('Código de acesso').fill('invalid');
  await page.getByRole('button',{name:'Entrar',exact:true}).click();
  await page.getByText(/Código inválido/).waitFor();
  await page.reload();
  await login('A');
  await check();
  await state(second,'A');
  await page.reload();
  await check();
  await page.screenshot({path:folder+'/k2-A-'+width+'.png',fullPage:true});
  await logout();
  await state(second,null);
  await login('B');
  await state(second,'B');
  for (const tab of [page,second]) {
    assert.equal(await tab.locator('[data-cart-sku]').count(),0);
    assert.doesNotMatch(await tab.locator('body').innerText(),/UR-TEST/);
  }
  await page.screenshot({path:folder+'/k2-B-'+width+'.png',fullPage:true});
  await logout();
  await login('A');
  await check();
  await second.close();
  if (width > 600) {
    await page.evaluate(() => {
      const read = Storage.prototype.getItem;
      Storage.prototype.getItem = function(key) {
        if (key.startsWith('ruah-k:')) throw Error('simulated');
        return read.call(this,key);
      };
    });
    await page.getByRole('button',{name:'Atualizar cotação'}).click();
    await page.getByText(/Não foi possível ler/).waitFor();
    await page.getByRole('button',{name:'Sair',exact:true}).click();
    await state(page,null);
    await page.reload();
    await login('A');
    await check();
    await page.evaluate(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key,value) {
        if (key.startsWith('ruah-k:')) throw Error('simulated');
        return write.call(this,key,value);
      };
    });
    await page.getByRole('button',{name:'Remover UR-TEST-PT-M'}).click();
    await page.getByText(/Não foi possível salvar/).waitFor();
    await page.reload();
    await check();
  }
  await logout();
  if (width > 600) {
    // A already has two pieces. A legitimate new guest revision adds two more.
    const hydrated = page.waitForResponse('**/api/experimental/session');
    await page.goto(base+'/product/fixture-shirt');
    assert.equal((await hydrated).status(),200);
    await page.getByText('Atualizando carrinho…').first().waitFor({state:'hidden'});
    const button = name => page.getByRole('button',{name,exact:true});
    await button('Preta').click();
    await button('M').click();
    await page.locator('[data-sku="UR-TEST-PT-M"]').waitFor();
    assert.ok(await button('Adicionar ao carrinho').isEnabled(), (await page.locator('main [role=status]').allInnerTexts()).join(' '));
    await button('Adicionar ao carrinho').click();
    await page.getByRole('dialog').waitFor();
    const confirm = button('Confirmar novas condições');
    if (await confirm.isVisible()) await confirm.click();
    await page.locator('[data-cart-total="1100"]').waitFor();
    await button('Aumentar quantidade de UR-TEST-PT-M').click();
    await page.locator('[data-cart-total="2100"]').waitFor();
    await page.goto(base+'/cart');
    await login('A');
    const quantity = page.locator('[data-cart-sku="UR-TEST-PT-M"] output');
    await page.locator('[data-quote-status="refused"]').waitFor();
    assert.equal(await quantity.innerText(),'3');
    await button('Diminuir quantidade de UR-TEST-PT-M').click();
    await quantity.getByText('2',{exact:true}).waitFor();
    assert.equal(await page.locator('[data-cart-total]').count(),0);
    await button('Diminuir quantidade de UR-TEST-PT-M').click();
    await page.locator('[data-quote-status="changed"]').waitFor();
    await confirm.click();
    await check();
    await logout();
    console.log('K2 PASS aggregate recovery 4 → 3 → 2');
  }
  console.log('K2 PASS',width,'guest → A → reload → guest → B empty → A intact');
}
