import vultr from "./vultr.js";

export default {
  ...vultr,
  id: "vultr-free",
  alias: "vultr-free",
  uiAlias: "vultr-free",
  display: {
    ...vultr.display,
    name: "Vultr Free",
  },
  category: "freeTier",
};
