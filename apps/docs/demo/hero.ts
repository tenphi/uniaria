/**
 * The home page hero's blueprint (`<home-blueprint>`): its cards are
 * UniAria Buttons in link mode, whose `data-hovered` and
 * `data-focus-visible` light their part of the drawing through CSS
 * (`HomeHeroStyles`), and this script plays the picker once, as a person
 * would use it: Escape clears the field, R and E filter the list, the down
 * arrow highlights two options in turn, and the tooltip shows the one cut
 * off. Each step lights the building block that handles it.
 *
 * The page's markup is the story's end, so without this script, or with
 * reduced motion, the drawing is complete and still. The story runs under
 * five seconds, once, when the drawing is first in view, and stops at its
 * end as soon as the person hovers or focuses anything in it. Cookbook swaps
 * pages without reloading them, so the element starts and stops itself as
 * it connects and disconnects.
 */

import '@uniaria/elements/button';

type Part = 'popover' | 'autocomplete' | 'listbox' | 'tooltip';

interface Step {
  /** The drawing's state, `data-step`; `undefined` is the end. */
  step?: 'cleared' | 'r' | 're' | 'first';
  lit: Part;
  /** The key being pressed, `data-key-id` on it. */
  key?: string;
  /** How long the step shows. */
  ms: number;
}

const story: readonly Step[] = [
  { lit: 'popover', ms: 700 },
  { step: 'cleared', lit: 'autocomplete', key: 'esc', ms: 700 },
  { step: 'r', lit: 'autocomplete', key: 'r', ms: 450 },
  { step: 're', lit: 'autocomplete', key: 'e', ms: 650 },
  { step: 'first', lit: 'listbox', key: 'down1', ms: 750 },
  { lit: 'tooltip', key: 'down2', ms: 1200 },
];

const reducedMotion = '(prefers-reduced-motion: reduce)';

if (!customElements.get('home-blueprint')) {
  customElements.define(
    'home-blueprint',
    class extends HTMLElement {
      #timer: ReturnType<typeof setTimeout> | undefined;
      #observer: IntersectionObserver | undefined;
      #hasPlayed = false;

      connectedCallback() {
        this.addEventListener('pointerover', this.#stop);
        this.addEventListener('focusin', this.#stop);
        if (this.#hasPlayed || matchMedia(reducedMotion).matches) return;
        this.#observer = new IntersectionObserver(
          ([entry]) => {
            if (!entry?.isIntersecting) return;
            this.#observer?.disconnect();
            this.#timer = setTimeout(() => this.#play(0), 600);
          },
          { threshold: 0.6 },
        );
        this.#observer.observe(this);
      }

      disconnectedCallback() {
        this.removeEventListener('pointerover', this.#stop);
        this.removeEventListener('focusin', this.#stop);
        this.#stop();
      }

      #play(index: number) {
        this.#hasPlayed = true;
        const step = story[index];
        if (!step || matchMedia(reducedMotion).matches) {
          this.#stop();
          return;
        }
        this.#show(step);
        this.#timer = setTimeout(() => this.#play(index + 1), step.ms);
      }

      #show({ step, lit, key }: Step) {
        if (step) this.dataset.step = step;
        else delete this.dataset.step;
        this.dataset.lit = lit;
        for (const cap of this.querySelectorAll<SVGElement>('[data-key-id]')) {
          cap.toggleAttribute('data-pressed', cap.dataset.keyId === key);
        }
      }

      // The end of the story, at once: what the markup shows.
      #stop = () => {
        this.#observer?.disconnect();
        clearTimeout(this.#timer);
        delete this.dataset.step;
        delete this.dataset.lit;
        for (const cap of this.querySelectorAll('[data-pressed]')) {
          cap.removeAttribute('data-pressed');
        }
      };
    },
  );
}
