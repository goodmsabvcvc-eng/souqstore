import handler from '../../../api/wallet.js';
import {netlifyBridge} from '../bridge.mjs';
export const config={path:'/api/wallet'};
export default netlifyBridge(handler,{required:["GITHUB_TOKEN", "ADMIN_PASSWORD", "DATA_REPO", "REPO"]});
