import handler from '../../../api/save-config.js';
import {netlifyBridge} from '../bridge.mjs';
export const config={path:'/api/save-config'};
export default netlifyBridge(handler,{required:["GITHUB_TOKEN", "ADMIN_PASSWORD", "REPO"]});
