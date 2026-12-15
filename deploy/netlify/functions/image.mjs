import handler from '../../../api/image.js';
import {netlifyBridge} from '../bridge.mjs';
export const config={path:'/api/image'};
export default netlifyBridge(handler,{required:["GITHUB_TOKEN", "REPO"]});
