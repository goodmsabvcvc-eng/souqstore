import handler from '../../../api/config.js';
import {netlifyBridge} from '../bridge.mjs';
export const config={path:'/api/config'};
export default netlifyBridge(handler,{required:["GITHUB_TOKEN", "CONFIG_REPO"]});
