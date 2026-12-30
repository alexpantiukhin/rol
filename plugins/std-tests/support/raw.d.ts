// Импорт файла текстом средствами Vite: типы Node в проекте не подключены.
declare module "*?raw" {
  const text: string;
  export default text;
}
