/**
 * A field that `Activity` hides and shows again, in a form it finds through
 * the page (#678): the form holds its value, so nothing is reported.
 */

import { Activity } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import type { FormHandle } from './form';
import { useForm } from './form';
import { useTagField } from './tag-field';

const roots: Root[] = [];

afterEach(() => {
  for (const root of roots.splice(0).reverse()) root.unmount();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

it('a tag field reports only what changed while it was away', async () => {
  let form!: FormHandle;
  function Page() {
    form = useForm();
    return (
      <form {...form.parts.root}>
        <main />
      </form>
    );
  }
  const show = (into: Element) => {
    const root = createRoot(into);
    roots.push(root);
    return root;
  };
  show(document.body.appendChild(document.createElement('div'))).render(
    <Page />,
  );
  await settle();
  const changes: unknown[] = [];
  function Field() {
    const { parts } = useTagField({
      name: 'f',
      defaultValue: ['Ana'],
      onTagsChange: (tags) => changes.push(tags.map(({ key }) => key)),
    });
    return (
      <div {...parts.root}>
        <label {...parts.label}>To</label>
        <input {...parts.input} />
      </div>
    );
  }
  // An app of its own, so no context gives it the form.
  const root = show(document.querySelector('main')!);
  const toggle = async (isOn: boolean) => {
    root.render(
      <Activity mode={isOn ? 'visible' : 'hidden'}>
        <Field />
      </Activity>,
    );
    await settle();
  };
  await toggle(true);
  form.actions.setValue('f', ['Ana', 'Cy']);
  await settle();
  changes.length = 0;
  await toggle(false);
  await toggle(true);
  expect(changes).toEqual([]);
  await toggle(false);
  form.actions.setValue('f', ['Dee']);
  await toggle(true);
  expect(changes).toEqual([['Dee']]);
});
