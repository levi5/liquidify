import type { Locale } from "#web/i18n.tsx";

export const HELPER_TABLE = `// lib/shared/tsx-helper-filters.ts
escape                -> escape
escapeOnce            -> escape_once
stripHtml             -> strip_html
strip                 -> strip
downcase              -> downcase
upcase                -> upcase
handleize             -> handleize
markdownify           -> markdownify
append                -> append
prepend               -> prepend
replace               -> replace
remove                -> remove
truncate              -> truncate
truncateWords         -> truncatewords
split                 -> split
join                  -> join
slice                 -> slice
sort                  -> sort
reverse               -> reverse
uniq                  -> uniq
compact               -> compact
sum                   -> sum
first                 -> first
last                  -> last
size                  -> size
money                 -> money
moneyWithCurrency     -> money_with_currency
moneyWithoutCurrency  -> money_without_currency
moneyWithoutTrailingZeros -> money_without_trailing_zeros
weightWithUnit        -> weight_with_unit
assetUrl              -> asset_url
imageUrl              -> image_url
linkTo                -> link_to
date                  -> date
structuredData        -> structured_data
defaultErrors         -> default_errors
urlEncode             -> url_encode`;

export const HELPER_USAGE = `import { downcase, handleize, moneyWithCurrency } from "liquidify";

<p>{downcase(product.title)}</p>
<a href={"/blogs/" + handleize(blog.title)}>{blog.title}</a>
<span>{moneyWithCurrency(product.price)}</span>`;

export const FORBIDDEN = `const FORBIDDEN_REACT_FILTERS = new Set([
  'markdownify',
  'handleize',
  'downcase',
  'upcase',
  'strip',
  'strip_html',
  'money',
  'money_without_currency',
])`;

export const STRING_LIKE = `const STRING_LIKE_METHODS = new Set([
  'toString', 'join', 'toLowerCase', 'toUpperCase', 'trim',
  'markdownify', 'handleize', 'strip', 'strip_html',
  'money', 'money_without_currency',
])`;

export const CLASSNAMES = `const CLASSNAMES_FNS = new Set(['classNames', 'classnames', 'clsx'])`;

export const CLASSNAME_USAGE = `<div className={classNames("card", isActive && "is-active")} />
<div className={styles.button} />
<div className={clsx(styles.card, "p-4", { "is-wide": wide })} />`;

export const HELPER_EX_ESCAPE = `// Escaping and sanitisation
import { escape, escapeOnce } from "liquidify";
<p>{escape(userInput)}</p>
<p>{escapeOnce(mixedContent)}</p>`;

export const HELPER_EX_JSON = `// JSON and data
import { json, raw } from "liquidify";
<script type="application/json">{json(data)}</script>
<Raw html={trustedHtml} />`;

export const HELPER_EX_DEFAULT = `// Defaults and translation
import { defaultValue, t, translate } from "liquidify";
<span>{defaultValue(product.title, "Untitled")}</span>
<span>{t('products.product.sale')}</span>
<span>{translate('products.product.new')}</span>`;

export const HELPER_EX_URLS = `// URLs and assets
import { assetUrl, imageUrl, urlEncode, linkTo } from "liquidify";
<img src={imageUrl(product.image, { width: 800 })} />
<link rel="stylesheet" href={assetUrl("theme.css")} />
<a href={urlEncode(searchTerm)}>Buscar</a>
<a href={linkTo("/products/" + product.handle, product.title)} />`;

export const HELPER_EX_MONEY = `// Money and weight
import { money, moneyWithCurrency, moneyWithoutCurrency, moneyWithoutTrailingZeros, weightWithUnit } from "liquidify";
<span>{money(product.price)}</span>
<span>{moneyWithCurrency(product.price)}</span>
<span>{moneyWithoutCurrency(product.price)}</span>
<span>{moneyWithoutTrailingZeros(product.price)}</span>
<span>{weightWithUnit(variant.weight)}</span>`;

export const HELPER_EX_DATE = `// Dates
import { date } from "liquidify";
<time>{date(product.published_at, "%d/%m/%Y")}</time>`;

export const HELPER_EX_SEO = `// SEO and forms
import { structuredData, defaultErrors } from "liquidify";

// structuredData(product) becomes {{ product | structured_data }}
<script type="application/ld+json">{structuredData(product)}</script>

// defaultErrors(form.errors) becomes {{ form.errors | default_errors }}
<FormBlock type="product" id={product.id}>
  {form.errors && <div role="alert">{defaultErrors(form.errors)}</div>}
</FormBlock>`;

export type FiltersCopy = {
  rule: string;
  ruleText: string;
  core: string;
  coreHeaders: string[];
  coreRows: string[][];
  collections: string;
  collectionsHeaders: string[];
  collectionsRows: string[][];
  money: string;
  moneyHeaders: string[];
  moneyRows: string[][];
  shopify: string;
  shopifyHeaders: string[];
  shopifyRows: string[][];
  helpers: string;
  helpersText: string;
  strings: string;
  stringsText: string;
  classnames: string;
  classnamesText: string;
  operators: string;
  operatorsText: string;
};

export const FILTERS_COPY: Record<Locale, FiltersCopy> = {
  "pt-BR": {
    rule: "A única regra sobre filtros",
    ruleText:
      "Filtro é coisa de Liquid. O compilador nunca inventa um filtro a partir de um método JS: quando você escreve um método que não tem filtro, o build falha em vez de emitir Liquid quebrado. O motivo é simples — um filtro roda no servidor Shopify, então ele precisa existir lá.",
    core: "Filtros core",
    coreHeaders: ["Filtro", "O que faz"],
    coreRows: [
      ["escape", "Escapa a string para HTML. Já é aplicado por padrão na interpolação."],
      ["escape_once", "Escapa sem reaplicar em entidades que já estão escapadas."],
      ["strip_html", "Remove todas as tags HTML."],
      ["strip", "Remove quebras de linha e espaços extras."],
      ["downcase / upcase", "Minúsculas e maiúsculas."],
      ["handleize", "Gera slug."],
      ["markdownify", "Renderiza Markdown. Indisponível dentro de ilhas."],
      ["append / prepend", "Concatena sufixo ou prefixo."],
      ["replace / remove", "Substitui ou apaga todas as ocorrências."],
      ["truncate", "Corta num limite de tamanho."],
      ["truncatewords", "Corta em fronteiras de palavra. Vem de truncateWords()."],
      ["split / join", "String para array e de volta."],
      ["slice", "Fatia array ou string."],
      ["url_encode", "Codifica percentualmente."],
    ],
    collections: "Filtros de coleção",
    collectionsHeaders: ["Filtro", "O que faz"],
    collectionsRows: [
      ["sort / reverse", "Ordena e inverte um array."],
      ["uniq / compact", "Remove duplicados e entradas nil."],
      ["sum", "Soma uma propriedade ao longo da coleção."],
      ["first / last", "Primeiro e último item."],
      ["size", "Tamanho de array ou string."],
      ["at_least / at_most", "Limita um número por baixo e por cima."],
      ["where / where_exp", "Emissão automática de .filter() e .map() com comparação."],
    ],
    money: "Dinheiro e peso",
    moneyHeaders: ["Filtro", "O que faz"],
    moneyRows: [
      ["money", "Formata como moeda, na moeda da loja."],
      ["money_with_currency", "Inclui o código da moeda."],
      ["money_without_currency", "Remove o código da moeda."],
      ["money_without_trailing_zeros", "Remove as casas decimais à direita."],
      ["weight_with_unit", "Formata um peso com sua unidade."],
    ],
    shopify: "Globais Shopify",
    shopifyHeaders: ["Filtro", "O que faz"],
    shopifyRows: [
      ["asset_url", "Resolve um arquivo em assets/."],
      ["image_url", "Redimensiona uma imagem. Args nomeados definem o tamanho."],
      ["image_tag / img_url", "Renderiza uma tag img completa."],
      ["stylesheet_tag / script_tag", "Renderizam as tags de CSS e JS."],
      ["link_to", "Renderiza uma tag de link."],
      ["t / translate", "Busca de tradução do Theme Editor."],
      ["date", "Formata uma data."],
      ["default", "Valor de reserva quando o valor é nil ou false."],
      ["default_errors", "Renderiza form.errors."],
      ["structured_data", "Serializa um objeto Shopify como JSON-LD de schema.org, para <script type=\"application/ld+json\">."],
      ["format_address", "Renderiza um endereço Shopify."],
      ["json", "Serializa em JSON, com < escapado como \\u003c."],
    ],
    helpers: "Helpers TSX",
    helpersText:
      "O caminho idiomático é chamar o helper em camelCase, não digitar o filtro. A tabela é fixa e verificada em tempo de build.",
    strings: "Métodos string-like",
    stringsText:
      "Estes dez métodos são tratados como filtro em posição de saída, porque o equivalente Liquid existe e o resultado é o mesmo.",
    classnames: "classNames / clsx",
    classnamesText:
      "Os três nomes são reconhecidos e compilados para uma lista estática de classes. Por isso precisam ser constantes: um valor calculado em runtime não pode virar Liquid estático.",
    operators: "Operadores",
    operatorsText:
      "Estes operadores são reescritos para a forma equivalente em Liquid, incluindo a guarda de nil que impede o erro clássico de objeto vazio.",
  },
  en: {
    rule: "The one rule about filters",
    ruleText:
      "Filters belong to Liquid. The compiler never invents a filter out of a JS method: when you write a method with no filter behind it, the build fails instead of emitting broken Liquid. The reason is simple — a filter runs on the Shopify server, so it has to exist there.",
    core: "Core filters",
    coreHeaders: ["Filter", "What it does"],
    coreRows: [
      ["escape", "Escapes a string for HTML. Already applied to interpolation by default."],
      ["escape_once", "Escapes without double-escaping existing entities."],
      ["strip_html", "Removes every HTML tag."],
      ["strip", "Strips newlines and extra whitespace."],
      ["downcase / upcase", "Lowercases and uppercases."],
      ["handleize", "Slugifies."],
      ["markdownify", "Renders Markdown. Unavailable inside islands."],
      ["append / prepend", "Concatenates a suffix or a prefix."],
      ["replace / remove", "Replaces or deletes every occurrence."],
      ["truncate", "Cuts at a length limit."],
      ["truncatewords", "Cuts on word boundaries. Emitted by truncateWords()."],
      ["split / join", "String to array and back."],
      ["slice", "Slices an array or string."],
      ["url_encode", "Percent-encodes."],
    ],
    collections: "Collection filters",
    collectionsHeaders: ["Filter", "What it does"],
    collectionsRows: [
      ["sort / reverse", "Sorts and reverses an array."],
      ["uniq / compact", "Removes duplicates and nil entries."],
      ["sum", "Adds a property across the collection."],
      ["first / last", "First and last entry."],
      ["size", "Length of an array or string."],
      ["at_least / at_most", "Clamps a number from below and above."],
      ["where / where_exp", "Emitted automatically by .filter() and .map() with a comparison."],
    ],
    money: "Money and weight",
    moneyHeaders: ["Filter", "What it does"],
    moneyRows: [
      ["money", "Formats as currency, in the store's currency."],
      ["money_with_currency", "Includes the currency code."],
      ["money_without_currency", "Drops the currency code."],
      ["money_without_trailing_zeros", "Drops trailing decimals."],
      ["weight_with_unit", "Formats a weight with its unit."],
    ],
    shopify: "Shopify globals",
    shopifyHeaders: ["Filter", "What it does"],
    shopifyRows: [
      ["asset_url", "Resolves a file in assets/."],
      ["image_url", "Resizes an image. Named args set the size."],
      ["image_tag / img_url", "Renders a complete img tag."],
      ["stylesheet_tag / script_tag", "Render the CSS and JS tags."],
      ["link_to", "Renders an anchor tag."],
      ["t / translate", "Theme Editor translation lookup."],
      ["date", "Formats a date."],
      ["default", "Fallback when the value is nil or false."],
      ["default_errors", "Renders form.errors."],
      ["structured_data", "Serializes a Shopify object as schema.org JSON-LD, for <script type=\"application/ld+json\">."],
      ["format_address", "Renders a Shopify address."],
      ["json", "Serializes as JSON, with < escaped as \\u003c."],
    ],
    helpers: "TSX helpers",
    helpersText:
      "The idiomatic path is calling the camelCase helper rather than typing the filter. The table is fixed and checked at build time.",
    strings: "String-like methods",
    stringsText:
      "These ten methods are treated as filters in output position, because the Liquid equivalent exists and the result is the same.",
    classnames: "classNames / clsx",
    classnamesText:
      "All three names are recognised and compiled to a static class list. That is why they must be constant: a value computed at runtime cannot become static Liquid.",
    operators: "Operators",
    operatorsText:
      "These operators are rewritten to their Liquid equivalent, including the nil guard that prevents the classic empty-object bug.",
  },
};
