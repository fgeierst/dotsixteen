import { sayInRegion } from '@dotfive/dot/announce'

// This page is ours, so all of it can use the function that some browsers lack.
document.ariaNotify ??= sayInRegion
