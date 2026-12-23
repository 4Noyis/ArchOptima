import { DesignPage, designMetadata, designParams } from "@/views/DesignPage";

type Props = { params: Promise<{ id: string }> };

export const generateStaticParams = designParams;
export const generateMetadata = ({ params }: Props) => designMetadata("en", params);

export default function Page({ params }: Props) {
  return <DesignPage lang="en" params={params} />;
}
