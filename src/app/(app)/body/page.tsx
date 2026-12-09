import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { BodyView } from "@/features/body/body-view";

export const metadata: Metadata = { title: "Body weight" };

export default function BodyPage() {
  return (
    <>
      <PageHeader title="Body weight" subtitle="Log it a few times a week — the trend matters more than any single day." />
      <BodyView />
    </>
  );
}
