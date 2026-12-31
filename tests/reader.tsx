import { PrivateDocs } from '../src/admin/PrivateDocs';
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import '../src/index.css';
import '../src/Hub.css';
import { GuideEditor } from '../src/admin/GuideEditor';
import { GuideReader } from '../src/components/Guides';
import { MarkdownContent } from '../src/components/MarkdownContent';
export function Fixture() {
  const [value, change] = useState('## Contoh\n\nIsi panduan');
  const media = { 'media/test.png': '/ipds/6308.png' };
  const doc = { id: 'demo', title: 'Uji', category: 'Tes' };
  return (
    <>
      <GuideEditor
        privateOnly
        media={media}
        upload={async () => {
          throw Error();
        }}
        value={value}
        change={change}
      />
      <GuideReader items={[doc]} current={doc}>
        <MarkdownContent route="#admin/privat?doc=demo" privateOnly media={media}>
          {value}
        </MarkdownContent>
      </GuideReader>
    </>
  );
}
document.documentElement.classList.add('dark');
createRoot(document.getElementById('root')!).render(
  location.hash.startsWith('#admin/') ? (
    <PrivateDocs
      session={{ id: 1, login: 'fixture', session: 'mock', expires: Date.now() + 60000 }}
      route={location.hash.slice(7)}
    />
  ) : (
    <Fixture />
  ),
);
