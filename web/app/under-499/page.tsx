import { BatchPage, batchMetadata } from "@/components/BatchPage";

export const revalidate = 3600;

export async function generateMetadata() {
  return batchMetadata(499);
}

export default function Page() {
  return <BatchPage limit={499} />;
}
