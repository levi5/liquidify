import { useLocale } from "#web/i18n.tsx";
import Snippet from "#web/components/Snippet/index.tsx";
import styles from "./style.module.css";
import { cx } from "#web/constants/cx";
import {
  CONFIG_ALLOWED_KEYS,
  CONFIG_CLI_OVERRIDE,
  CONFIG_COPY,
  CONFIG_DEFAULT,
  CONFIG_FULL,
  CONFIG_ISLAND_CSS,
  CONFIG_ISLAND_CSS_OUTPUT,
  CONFIG_LIMITS_TYPE,
  CONFIG_MINIMAL,
  CONFIG_PROGRAMMATIC,
  CONFIG_TYPE,
  type ConfigRow,
} from "#web/cms/config.ts";

function OptionTable({ headers, rows }: { headers: string[]; rows: ConfigRow[] }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              <td>
                <code>{row[0]}</code>
              </td>
              <td>
                <code className="muted-code">{row[1]}</code>
              </td>
              <td>
                <code className="muted-code">{row[2]}</code>
              </td>
              <td>{row[3]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ConfigReference() {
  const { locale } = useLocale();
  const copy = CONFIG_COPY[locale];

  return (
    <section className={cx("wrap", "section", styles.configReference)}>
      <h2>{copy.title}</h2>
      <p className="section-sub">{copy.intro}</p>

      <h3>{copy.options}</h3>
      <p className="ref-note">{copy.optionsText}</p>
      <OptionTable headers={copy.optionsHeaders} rows={copy.optionsRows} />
      <p className="ref-note">{copy.optionsNote}</p>

      <div className={styles.configCodeGrid}>
        <div>
          <Snippet title={copy.defaultsTitle} code={CONFIG_DEFAULT} language="tsx" />
        </div>
        <div>
          <Snippet title={copy.minimalTitle} code={CONFIG_MINIMAL} language="json" />
        </div>
      </div>

      <Snippet title={copy.fullTitle} code={CONFIG_FULL} language="json" />

      <h3>{copy.react}</h3>
      <p className="ref-note">{copy.reactText}</p>
      <OptionTable headers={copy.reactHeaders} rows={copy.reactRows} />

      <div className="ref-block">
        <h4>{copy.islandCssTitle}</h4>
        <p className="ref-note">{copy.islandCssText}</p>
        <ul className={styles.configList}>
          {copy.islandCssItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <div className={styles.configCodeGrid}>
          <div>
            <Snippet title="liquidify.config.json" code={CONFIG_ISLAND_CSS} language="json" />
          </div>
          <div>
            <Snippet title={locale === "pt-BR" ? "Saída gerada" : "Generated output"} code={CONFIG_ISLAND_CSS_OUTPUT} language="liquid" />
          </div>
        </div>
        <p className="ref-note">{copy.islandCssDefault}</p>
      </div>

      <h3>{copy.limits}</h3>
      <p className="ref-note">{copy.limitsText}</p>
      <OptionTable headers={copy.limitsHeaders} rows={copy.limitsRows} />
      <p className="ref-note">{copy.limitsNote}</p>
      <Snippet title="lib/core/entities/build-limits.ts" code={CONFIG_LIMITS_TYPE} language="tsx" />

      <h3>{copy.performance}</h3>
      <p className="ref-note">{copy.performanceText}</p>
      <div className={styles.configGuidance}>
        <article>
          <h4>{copy.modeTitle}</h4>
          <ul>
            {copy.modeItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
        <article>
          <h4>{copy.concurrencyTitle}</h4>
          <ul>
            {copy.concurrencyItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
      </div>
      <div className="ref-block">
        <h4>{copy.overrideTitle}</h4>
        <p className="ref-note">{copy.overrideText}</p>
        <Snippet title="shell" code={CONFIG_CLI_OVERRIDE} language="plain" />
      </div>

      <h3>{copy.programmatic}</h3>
      <p className="ref-note">{copy.programmaticText}</p>
      <OptionTable headers={copy.programmaticHeaders} rows={copy.programmaticRows} />
      <p className="ref-note">{copy.programmaticNote}</p>
      <div className={styles.configCodeGrid}>
        <div>
          <Snippet title="lib/core/entities/config.ts" code={CONFIG_TYPE} language="tsx" />
        </div>
        <div>
          <Snippet title={locale === "pt-BR" ? "Uso programático" : "Programmatic usage"} code={CONFIG_PROGRAMMATIC} language="tsx" />
        </div>
      </div>

      <h3>{copy.discovery}</h3>
      <p className="ref-note">{copy.discoveryText}</p>
      <ol className={styles.configOrder}>
        {copy.discoveryItems.map((item) => (
          <li key={item}>
            <code>{item}</code>
          </li>
        ))}
      </ol>
      <p className="ref-note">{copy.discoveryNote}</p>

      <h3>{copy.validation}</h3>
      <Snippet title="lib/infra/adapters/config/config-loader.ts" code={CONFIG_ALLOWED_KEYS} language="tsx" />
      <ul className={styles.configList}>
        {copy.validationItems.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <div className={styles.configGuidance}>
        <article>
          <h3>{copy.paths}</h3>
          <ul>
            {copy.pathItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
        <article>
          <h3>{copy.csp}</h3>
          <p>{copy.cspText}</p>
          <ul>
            {copy.cspItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  );
}
