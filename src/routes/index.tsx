import { createFileRoute } from "@tanstack/react-router";
import { CareDesk } from "@/components/care-desk";
import { getCarePrepCatalog } from "@/lib/care-prep.functions";

export const Route = createFileRoute("/")({
  loader: () => getCarePrepCatalog(),
  component: Home,
});

function Home() {
  const catalog = Route.useLoaderData();
  return <CareDesk catalog={catalog} />;
}
