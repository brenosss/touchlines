import { createPage } from "@/createPage";
import { Layout } from "@/GameInterface/Components/Layout";
import { TestScreen } from "@/GameInterface/TestScreen";

function TestPage() {
  return (
    <Layout>
      <TestScreen />
    </Layout>
  );
}

createPage(TestPage);
