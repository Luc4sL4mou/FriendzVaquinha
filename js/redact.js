// Censura automática de comprovantes, feita no navegador antes do envio.
// O arquivo original nunca sai do computador: só a imagem já tarjada é enviada.
const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const LARGURA_MAX = 1200;

// Comprovantes ficam públicos: nomes também são tarjados (o nome real só os admins veem, pelo painel).
const ROTULO = /^(nome|pagador|recebedor|favorecido|destinat[aá]rio|titular|cpf|cnpj|ag[eê]ncia|conta|chave|telefone|celular|e-?mail)\b/i;
const VALOR = [
  /^\S{3}\.\S{3}\.\S{3}-\S{2}$/,      // CPF inteiro ou mascarado (***.123.456-**)
  /^\d{11}$/,                          // CPF ou celular sem pontuação
  /@/,                                 // e-mail
  /^\(?\d{2}\)?9?\d{4}-?\d{4}$/,       // telefone
  /^9?\d{4}-\d{4}$/,                   // telefone sem DDD
  /^[0-9a-f]{8}-[0-9a-f]{4}/i,         // chave Pix aleatória
];

// lines: saída do Tesseract (cada linha com words[{text, bbox}]). Devolve retângulos a tarjar.
export function caixasSensiveis(lines) {
  const caixas = [];
  const tarja = w => caixas.push({ x: w.bbox.x0 - 4, y: w.bbox.y0 - 4, w: w.bbox.x1 - w.bbox.x0 + 8, h: w.bbox.y1 - w.bbox.y0 + 8 });
  let tarjarLinha = false;
  for (const { words } of lines) {
    if (tarjarLinha) { words.forEach(tarja); tarjarLinha = false; continue; }
    const i = words.findIndex(w => ROTULO.test(w.text));
    const antes = i < 0 ? words : words.slice(0, i);
    antes.filter(w => VALOR.some(r => r.test(w.text))).forEach(tarja);
    if (i >= 0) {
      const depois = words.slice(i + 1);
      depois.forEach(tarja);
      tarjarLinha = !depois.some(w => /\d/.test(w.text)); // rótulo sozinho: o valor está na linha de baixo
    }
  }
  return caixas;
}

const carregarScript = src => new Promise((ok, erro) => {
  const s = Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => erro(new Error('falha ao baixar ' + src)) });
  document.head.append(s);
});

async function paraCanvas(arquivo) {
  const cv = document.createElement('canvas');
  if (arquivo.type === 'application/pdf') {
    const pdfjs = await import(PDFJS);
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS.replace('pdf.min', 'pdf.worker.min');
    const pdf = await pdfjs.getDocument({ data: await arquivo.arrayBuffer() }).promise;
    const pagina = await pdf.getPage(1); // shortcut: só a 1ª página; comprovantes Pix têm uma
    const vp = pagina.getViewport({ scale: 1 });
    const viewport = pagina.getViewport({ scale: Math.min(2, LARGURA_MAX / vp.width) });
    cv.width = viewport.width; cv.height = viewport.height;
    await pagina.render({ canvasContext: cv.getContext('2d'), viewport }).promise;
    return cv;
  }
  if (!arquivo.type.startsWith('image/')) throw new Error('envie uma imagem ou um PDF');
  const img = await createImageBitmap(arquivo);
  const k = Math.min(1, LARGURA_MAX / img.width);
  cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return cv;
}

// Mostra o comprovante já tarjado em `host`; arrastar o mouse cria tarjas extras.
export async function abrirRedator(arquivo, host) {
  host.replaceChildren('Lendo o comprovante e escondendo dados sensíveis… (pode levar alguns segundos)');
  const base = await paraCanvas(arquivo);
  if (!window.Tesseract) await carregarScript(TESSERACT);
  const { data } = await window.Tesseract.recognize(base, 'por');
  const caixas = caixasSensiveis(data.lines);

  const cv = Object.assign(document.createElement('canvas'), { width: base.width, height: base.height, className: 'redator' });
  const g = cv.getContext('2d');
  const desenhar = extra => {
    g.drawImage(base, 0, 0);
    g.fillStyle = '#000';
    for (const c of extra ? [...caixas, extra] : caixas) g.fillRect(c.x, c.y, c.w, c.h);
  };
  const ponto = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
  const caixa = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  let inicio = null;
  cv.onpointerdown = e => { inicio = ponto(e); cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (inicio) desenhar(caixa(inicio, ponto(e))); };
  cv.onpointerup = e => {
    if (!inicio) return;
    const c = caixa(inicio, ponto(e)); inicio = null;
    if (c.w > 5 && c.h > 5) caixas.push(c);
    desenhar();
  };
  const botao = (textContent, onclick) => Object.assign(document.createElement('button'), { type: 'button', className: 'botao mini fantasma', textContent, onclick });
  const acoes = Object.assign(document.createElement('div'), { className: 'acoes tarjas' });
  acoes.append(
    botao('Desfazer última tarja', () => { caixas.pop(); desenhar(); }),
    botao('Remover todas as tarjas', () => {
      if (!confirm('Remover todas as tarjas? O comprovante fica público: tarje de novo os dados sensíveis antes de enviar.')) return;
      caixas.length = 0; desenhar();
    }),
  );
  const dica = Object.assign(document.createElement('p'), {
    className: 'dica',
    textContent: `${caixas.length} dado(s) sensível(is) tarjado(s) automaticamente. Confira: se sobrou algo (CPF, agência, conta, chave), arraste o mouse por cima para tarjar.`,
  });
  host.replaceChildren(dica, cv, acoes);
  desenhar();
  return { blob: () => new Promise(ok => { desenhar(); cv.toBlob(ok, 'image/jpeg', 0.85); }) };
}
