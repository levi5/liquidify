import { useLocale } from "#web/i18n.tsx";
import Snippet from "#web/components/Snippet/index.tsx";
import styles from "./style.module.css";
import { cx } from "#web/constants/cx";

const COMMANDS = `liquidify studio
liquidify studio --config ./liquidify.config.json --port 4174

liquidify build --watch --studio
liquidify build --watch --studio --studio-port 0`;

const EVENTS = `event: build:end
data: {
  "type": "build:end",
  "summary": {
    "durationMs": 608,
    "files": 71,
    "rebuilt": 1,
    "skipped": 70,
    "outputFiles": 68,
    "errors": 0,
    "warnings": 0
  },
  "outputs": ["sections/newsletter.liquid"],
  "outputsTruncated": false
}`;

export default function StudioGuide() {
  const { locale } = useLocale();
  const copy = locale === "pt-BR" ? {
    kicker: "Workspace local",
    title: "Studio: inspecione o build antes do tema",
    intro: "Studio é uma interface local que mostra o que o seu TSX vira antes de o arquivo chegar ao tema. Ele roda no seu computador, só em loopback, com plugins desligados e sem escrever arquivo nenhum.",
    usage: "Comandos",
    operations: "As cinco operações",
    operationItems: [
      "Theme inspector: navega as fontes reais, o Liquid gerado atribuído pelo manifesto do compilador e o impacto de dependências.",
      "Compile TSX: compila TSX avulso (sem imports) ou um arquivo do projeto com os imports dele.",
      "Check project: compila e valida o tema em memória, com contagens, diagnósticos e tempo por fase.",
      "Preview changes: lista as criações, atualizações e remoções planejadas contra o que está no disco.",
      "Project health: checa Node, descoberta de fontes, limite de saída e CSP estrita.",
    ],
    live: "Sessão de watch ao vivo",
    liveText: "Com build --watch --studio, o Studio acompanha o watch de verdade em vez de esperar você clicar em rodar. Os eventos chegam por Server-Sent Events em /api/events, lidos com fetch para o token continuar em header.",
    liveItems: [
      "Estado da sessão, arquivo alterado e duração do último rebuild.",
      "As últimas 20 atividades, repostas a partir das últimas 50 do servidor.",
      "Aviso de resultado obsoleto quando o tema é reconstruído depois do que está na tela.",
      "Re-run opcional a cada rebuild, lembrado no navegador.",
    ],
    liveNote: "O build do watch escreve o tema e roda os seus plugins; as operações do Studio continuam read-only, em memória e sem plugins — por isso o selo diz READ ONLY · WATCH WRITES. O re-run é uma compilação separada e não reaproveita o builder do watch, então as contagens podem divergir do terminal.",
    payload: "O que trafega no evento",
    payloadText: "Só contagens: arquivos, recompilados, ignorados, saídas, erros, warnings, duração e até 50 caminhos de saída. Conteúdo de arquivo e mensagem de diagnóstico nunca são transmitidos; nomes e mensagens de falha são truncados.",
    simulation: "Simulação de Liquid",
    simulationText: "Depois de compilar um TSX avulso, você escreve um contexto JSON e renderiza o Liquid gerado num worker descartável, com trace de até 200 eventos de execução — token executado, escopo antes e depois, saída produzida.",
    simulationNote: "O LiquidJS embutido é uma aproximação local, não a Shopify. Tags, filtros e objetos da plataforma podem faltar ou divergir. Confirme sempre num tema de desenvolvimento.",
    limits: "Limites e segurança",
    limitItems: [
      "Só loopback IPv4, CSP estrita, token de sessão aleatório e validação de Host e Origin.",
      "Operações rodam uma por vez, em workers canceláveis com prazo de 30 segundos.",
      "Workers são um limite de recursos, não um sandbox: abra apenas projetos confiáveis.",
      "Nenhuma operação escreve arquivo gerado, manifesto ou configuração.",
      "Não substitui o Shopify Theme Check nem valida uma loja de desenvolvimento.",
    ],
  } : {
    kicker: "Local workspace",
    title: "Studio: inspect the build before the theme",
    intro: "Studio is a local interface that shows what your TSX becomes before the file reaches your theme. It runs on your machine, on loopback only, with plugins disabled and without writing any file.",
    usage: "Commands",
    operations: "The five operations",
    operationItems: [
      "Theme inspector: browses real sources, the generated Liquid attributed by the compiler manifest, and dependency impact.",
      "Compile TSX: compiles standalone TSX (no imports) or a project file together with its imports.",
      "Check project: compiles and validates the theme in memory, with counts, diagnostics and phase timings.",
      "Preview changes: lists planned creates, updates and deletions against what is on disk.",
      "Project health: checks Node, source discovery, the output boundary and strict CSP.",
    ],
    live: "Live watch session",
    liveText: "With build --watch --studio, Studio follows the real watch session instead of waiting for you to press run. Events arrive as Server-Sent Events on /api/events, read with fetch so the session token stays in a header.",
    liveItems: [
      "Session state, the changed file and the duration of the last rebuild.",
      "The last 20 activities, replayed from the server's last 50 on connect.",
      "A stale notice when the theme is rebuilt after the result on screen.",
      "An optional re-run after each rebuild, remembered in the browser.",
    ],
    liveNote: "The watch build writes your theme and runs your plugins; Studio's own operations stay read-only, in memory and without plugins — which is why the badge reads READ ONLY · WATCH WRITES. The re-run is a separate compilation and does not reuse the watch builder, so counts can differ from the terminal.",
    payload: "What the event carries",
    payloadText: "Counts only: files, rebuilt, skipped, outputs, errors, warnings, duration and up to 50 output paths. File contents and diagnostic messages are never streamed; filenames and failure messages are truncated.",
    simulation: "Liquid simulation",
    simulationText: "After compiling standalone TSX you write a JSON context and render the generated Liquid in a disposable worker, with a trace of up to 200 execution events — executed token, scope before and after, output produced.",
    simulationNote: "The bundled LiquidJS is a local approximation, not Shopify. Platform tags, filters and objects may be missing or differ. Always confirm in a development theme.",
    limits: "Limits and security",
    limitItems: [
      "IPv4 loopback only, strict CSP, a random session token and Host and Origin validation.",
      "Operations run one at a time, in cancellable workers with a 30-second deadline.",
      "Workers are a resource boundary, not a sandbox: only open trusted local projects.",
      "No operation writes a generated file, a manifest or configuration.",
      "It does not replace Shopify Theme Check or validate a development store.",
    ],
  };
  return (
    <section className={cx("wrap", "section", styles.studioGuide)}>
      <p className="kicker">{copy.kicker}</p>
      <h2>{copy.title}</h2>
      <p className="section-sub">{copy.intro}</p>
      <div className={styles.studioGrid}>
        <article>
          <h3 id="operations">{copy.operations}</h3>
          <ul>{copy.operationItems.map((item) => <li key={item}>{item}</li>)}</ul>
        </article>
        <div>
          <Snippet title={copy.usage} code={COMMANDS} language="plain" />
        </div>
      </div>
      <div className={styles.studioGrid}>
        <article>
          <h3 id="live">{copy.live}</h3>
          <p>{copy.liveText}</p>
          <ul>{copy.liveItems.map((item) => <li key={item}>{item}</li>)}</ul>
          <p className="ref-note">{copy.liveNote}</p>
          <h3 id="payload">{copy.payload}</h3>
          <p>{copy.payloadText}</p>
        </article>
        <div>
          <Snippet title="/api/events" code={EVENTS} language="plain" />
        </div>
      </div>
      <div className={styles.studioBottom}>
        <article>
          <h3 id="simulation">{copy.simulation}</h3>
          <p>{copy.simulationText}</p>
          <p className="ref-note">{copy.simulationNote}</p>
        </article>
        <article>
          <h3 id="limits">{copy.limits}</h3>
          <ul>{copy.limitItems.map((item) => <li key={item}>{item}</li>)}</ul>
        </article>
      </div>
    </section>
  );
}
