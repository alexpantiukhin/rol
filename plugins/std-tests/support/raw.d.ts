// Importing a file as text by means of Vite: Node types are not connected in the project.
declare module "*?raw" {
  const text: string;
  export default text;
}
