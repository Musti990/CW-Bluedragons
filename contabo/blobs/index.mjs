import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const b = require("./index.cjs");
export const { getStore, getDeployStore, listStores, connectLambda } = b;
export default b;
