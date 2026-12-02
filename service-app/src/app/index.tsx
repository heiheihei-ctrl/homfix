import { Redirect, type Href } from 'expo-router';

export default function IndexRedirect() {
  return <Redirect href={'/(tabs)' as Href} />;
}
