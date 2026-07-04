import { Client, Account, Databases, Storage, Query, ID } from 'appwrite'

const endpoint = import.meta.env.VITE_APPWRITE_ENDPOINT?.trim() || ''
const projectId = import.meta.env.VITE_APPWRITE_PROJECT_ID?.trim() || ''

if (!endpoint || !projectId) {
  console.warn(
    'Warning: Appwrite endpoint or Project ID is not configured. Please fill in your .env file.'
  )
}

const client = new Client()
client
  .setEndpoint(endpoint || 'https://cloud.appwrite.io/v1')
  .setProject(projectId || 'placeholder')

export const account = new Account(client)
export const databases = new Databases(client)
export const storage = new Storage(client)
export { Query, ID }
export default client
