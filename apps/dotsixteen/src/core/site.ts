// Where the app lives, and what its records on AT Protocol are called. The build reads this too, for the metadata that login needs.

/** The default deployment origin. A build can set its own origin with VITE_SITE. */
export const SITE = 'https://dotsixteen.de'
/** The lexicon of published dots, see lexicons/. Not to be changed with the address: dots that are published keep their name. */
export const COLLECTION = 'de.dotsixteen.dot'
/** May write dots, and nothing else in the account. */
export const SCOPE = `atproto repo:${COLLECTION}`
