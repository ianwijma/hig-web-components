import { randomise, replay, settings, update } from './store';
import './d3-hybrid';
import './tanstack';
import './chartjs';
import './echarts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

$('randomise').addEventListener('click', randomise);
$('replay').addEventListener('click', replay);

const dark = $('dark');
dark.addEventListener('click', () => {
  update({ dark: !settings.dark });
  dark.textContent = `Dark: ${settings.dark ? 'on' : 'off'}`;
  dark.setAttribute('aria-pressed', String(settings.dark));
});

const reduce = $('reduce');
reduce.addEventListener('click', () => {
  update({ reduce: !settings.reduce });
  reduce.textContent = `Reduce Motion: ${settings.reduce ? 'on' : 'off'}`;
  reduce.setAttribute('aria-pressed', String(settings.reduce));
});

$<HTMLInputElement>('accent').addEventListener('input', (e) => update({ accent: (e.target as HTMLInputElement).value }));

// Start state from the URL, used by the evidence script: ?dark=1&reduce=1
const params = new URLSearchParams(location.search);
update({ dark: params.get('dark') === '1', reduce: params.get('reduce') === '1' });
