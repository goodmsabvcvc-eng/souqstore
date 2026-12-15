import handler from '../../../api/upload-image.js';
import {netlifyBridge} from '../bridge.mjs';
export const config={path:'/api/upload-image'};
export default netlifyBridge(handler,{required:["GITHUB_TOKEN", "ADMIN_PASSWORD", "REPO"]});
