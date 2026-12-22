import { texts } from "../texts/bg";

export function meta() {
  return [
    { title: texts.siteName },
    { name: "description", content: texts.siteDescription },
  ];
}

export default function Home() {
  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-3xl font-bold">{texts.siteName}</h1>
      <p className="mt-2">{texts.comingSoon}</p>
    </main>
  );
}
