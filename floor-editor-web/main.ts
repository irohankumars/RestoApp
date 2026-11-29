import { mount } from 'svelte';
import Editor from './Editor.svelte';
import './floor.css';

mount(Editor, { target: document.getElementById('floor-root')! });
