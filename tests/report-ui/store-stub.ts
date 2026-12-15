// The fixture passes its own Mindprint and model to the report.
// Never contact a production vault while running browser UI tests.
import type {AppState} from "../../src/lib/mindprint/types";
const state={mindprints:[]} as unknown as AppState;
export const useStore=<T,>(select:(s:AppState)=>T):T=>select(state);
export const getState=()=>state;
