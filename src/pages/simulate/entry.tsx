import { createPage } from "@/createPage";
import { Layout } from "@/GameInterface/Components/Layout";
import { SimulationScreen } from "@/GameInterface/SimulationScreen";

function SimulatePage() {
  return (
    <Layout>
      <SimulationScreen />
    </Layout>
  );
}

createPage(SimulatePage);
