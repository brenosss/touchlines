import { createPage } from "@/createPage";
import { Layout } from "@/GameInterface/Components/Layout";
import { MatchScreen } from "@/GameInterface/MatchScreen";

function MatchPage() {
  return (
    <Layout>
      <MatchScreen />
    </Layout>
  );
}

createPage(MatchPage);
