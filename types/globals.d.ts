// App-wide globals shared between the script files (no build step; each file is a plain <script>)
declare var QC: any;
declare var QCU: any;
declare var QCPlan: any;
declare var module: any;
interface Window { QC: any; QCU: any; QCPlan: any; [k: string]: any }
interface Navigator { standalone?: boolean }
