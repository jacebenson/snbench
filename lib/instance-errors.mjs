// What an instance failure looks like in a tool's output: a snow_adc 500, a gateway status, or a 401. The harness
// supplies working credentials, so a 401 means a lapsed instance session or another run on the shared user, not the tool.
const INSTANCE_ERROR = /snow_adc|50[0234] (Internal Server Error|Bad Gateway|Service Unavailable|Gateway Timeout)|401 Unauthorized|(status(?: code)?|HTTP[/\d.]*):? ?(50[0234]|401)\b|\brequest timed out\b/i
// Two that look like one and are not: every healthy answer's own "server: snow_adc" header, which a tool that prints headers
// shows, and the 500 the platform gives a request whose body it cannot read. Counted, they had sn rerun one ticket 25 times
// (21 and 22 Dec 2026).
const HEALTHY = /server\W{1,12}snow_adc/gi, BAD_REQUEST = /Invalid Request Body/i
export const instanceFailed = (text) => !BAD_REQUEST.test(text) && INSTANCE_ERROR.test(text.replace(HEALTHY, ''))
