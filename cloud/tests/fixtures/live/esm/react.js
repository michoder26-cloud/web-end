// What esm.sh gives for "react", made from the local UMD build so the test needs no network.
import '/vendor/react.production.min.js'
const React = self.React
export default React
export const { Children, Component, Fragment, StrictMode, createContext, createElement, forwardRef, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } = React
