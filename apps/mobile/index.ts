import { registerRootComponent } from "expo";
import App from "./App";
import { registerBankSmsHeadlessTask } from "./src/lib/bankSmsWatcher";

registerBankSmsHeadlessTask();
registerRootComponent(App);