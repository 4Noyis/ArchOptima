import { ArenaDesignPage, arenaDesignMetadata, arenaDesignParams } from "@/views/ArenaDesignPage";

type Props = { params: Promise<{ level: string }> };

export const generateStaticParams = arenaDesignParams;
export const generateMetadata = ({ params }: Props) => arenaDesignMetadata("tr", params);

export default function Page({ params }: Props) {
  return <ArenaDesignPage lang="tr" params={params} />;
}
