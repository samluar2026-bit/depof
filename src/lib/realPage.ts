// Vista previa real: la web del espacio pasa a ser la página completa (sin iframe),
// con origen https://depof.lovable.app. Su código corre en el mismo origen que depof.
export function showRealPage(html: string) {
  const doc = /^\s*<!doctype/i.test(html) ? html : `<!DOCTYPE html>${html}`;
  document.open();
  document.write(doc);
  document.close();
}
