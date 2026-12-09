import Minimal from './Minimal';
import Bento from './Bento';
import Terminal from './Terminal';

/** Every template is (data, preview) => JSX over the same PortfolioData shape. Switching = changing one field. */
export const TEMPLATES = { minimal: Minimal, bento: Bento, terminal: Terminal };

export default function PortfolioRenderer({ data, preview = false, templateId }) {
  const T = TEMPLATES[templateId || data.templateId] || Minimal;
  return <T data={data} preview={preview} />;
}
